import { walk } from '../../ast/walk.mjs';
import { walkScoped } from './scope-walk.mjs';
import { swiftKey } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftAccess, swiftDeadBranch, swiftDeclaredAt, swiftEnter, swiftExtendedName, swiftImport, swiftName, swiftSelfTypes, swiftStatic, swiftSupers, swiftTooDeep, swiftTypeParameters, swiftTypesNamed } from './swift-syntax.mjs';
/** How many times over the text of the file is scanned for the names of damaged types, one inside another. */
const DAMAGED_TEXT_BUDGET = 4;
// Any character past ASCII counts as one of a name: Swift allows most of them, emoji among them, and a name too many only keeps a search from an answer.
const NAME = '(?:`[^`\\n]+`|[A-Za-z_\\u{80}-\\u{10ffff}][\\w\\u{80}-\\u{10ffff}]*)';
const NAMES = new RegExp(NAME, 'gu');
const DECLARED_IN_TEXT = new RegExp(`(?<![\\w\\u{80}-\\u{10ffff}])(?:struct|class|enum|actor|protocol|typealias|associatedtype|macro|func|let|var)\\s+(${NAME})`, 'gu');
/** A name with what follows the name of a type, after a word: the word may be a keyword cut short. */
const AFTER_A_WORD = new RegExp(`(?<![\\w@.\\u{80}-\\u{10ffff}])([a-z]+)[ \\t]+(${NAME})(?=[ \\t]*(?:[:<{=]|where\\b))`, 'gu');
/** The whole words a type is written after, not declared. */
const BEFORE_A_USE = new Set('any as await borrowing case catch consuming else extension for guard if import in inout is isolated repeat return sending some switch throw throws try where while'.split(' '));
const bare = (name) => (name.length > 2 && name.startsWith('`') ? name.slice(1, -1) : name);
const DECLARED_KINDS = new Map([...SWIFT_TYPE_KINDS, ['typealias_declaration', 'typealias'], ['associatedtype_declaration', 'associatedtype'], ['macro_declaration', 'macro']]);
/** The end of the first declaration or statement with a body in a type, an extension or the file. */
function firstBodyEnd(around, braceAfter, lineOf, count) {
    let end = Infinity;
    walk(around, (node) => {
        count();
        if (end !== Infinity || !node.isNamed)
            return false;
        if (node.id === around.id || swiftEnter(SWIFT_TOP, node, lineOf) === undefined)
            return true;
        if (braceAfter(node.startIndex) < node.endIndex)
            end = node.endIndex;
        return false;
    });
    return end;
}
function damageOf(root, lineOf, count) {
    const out = { from: Infinity, unbalanced: false, stray: false };
    let openAtTop = 0;
    walkScoped(root, 'top', (node, at) => {
        count();
        if (node.type !== 'ERROR' && !node.isMissing)
            return node.hasError && (at === 'top' && swiftEnter(SWIFT_TOP, node, lineOf) === undefined ? 'top' : 'inside');
        out.from = Math.min(out.from, node.startIndex);
        if (node.type === '}')
            out.unbalanced = true;
        let open = 0;
        for (const child of node.children) {
            const step = child?.type === '{' ? 1 : child?.type === '}' ? -1 : 0;
            open += step;
            if (at === 'top' && (openAtTop += step) < 0)
                out.stray = true;
        }
        if (open !== 0)
            out.unbalanced = true;
        return false;
    });
    return out;
}
/** The text of a node without its comments and the strings closed on their own line: prose, where a word before a name is no keyword cut short. */
function withoutProse(node, count) {
    const text = node.text;
    let out = '';
    let from = 0;
    walk(node, (inner) => {
        count();
        const prose = inner.type === 'line_comment' || inner.type === 'block_comment' || (inner.type === 'string_literal' && !inner.hasError && inner.startPosition.row === inner.endPosition.row);
        if (!prose)
            return true;
        out += text.slice(from, inner.startIndex - node.startIndex);
        from = inner.endIndex - node.startIndex;
        return false;
    });
    return out + text.slice(from);
}
/** The names a pattern of `let` or `var` binds, in the order written. */
function patternNames(pattern, count) {
    const out = [];
    const queue = [pattern];
    for (let i = 0; i < queue.length; i++) {
        const node = queue[i];
        count();
        if (node.type === 'identifier')
            out.push(node);
        else
            for (const child of node.namedChildren)
                if (child !== null)
                    queue.push(child.childForFieldName('pattern') ?? child);
    }
    return out;
}
/** The names a declaration declares, none where the name is missing; undefined for any other node. */
function declaredNames(node, count) {
    const names = [];
    const add = (name) => {
        if (name && name.text !== '')
            names.push(swiftName(name));
    };
    if (node.type === 'function_declaration' || DECLARED_KINDS.has(node.type)) {
        add(node.childForFieldName('name'));
        return { names, kind: 'func' };
    }
    if (node.type === 'constant_declaration' || node.type === 'variable_declaration') {
        for (const binding of node.namedChildren) {
            const pattern = binding?.type === 'pattern_binding' ? binding.childForFieldName('pattern') : null;
            if (pattern)
                for (const name of patternNames(pattern, count))
                    add(name);
        }
        return { names, kind: 'value' };
    }
    if (node.type !== 'enum_case_declaration')
        return undefined;
    for (const item of node.namedChildren)
        if (item?.type === 'enum_case')
            add(item.childForFieldName('name'));
    return { names, kind: 'case' };
}
/** Where the name a declaration declares is written: of its first name when it declares several. */
function nameStart(node) {
    const own = node.childForFieldName('name');
    if (own)
        return own.startIndex;
    const first = node.namedChildren.find((child) => child?.type === 'pattern_binding' || child?.type === 'enum_case');
    return (first ?? node).startIndex;
}
export function swiftFileFacts(root, lineOf, count = () => { }) {
    const imports = [];
    const declarations = [];
    const extensions = [];
    const lists = [];
    const damage = root.hasError ? damageOf(root, lineOf, count) : { from: Infinity, unbalanced: false, stray: false };
    const text = root.hasError ? root.text : '';
    const braceAfter = (index) => {
        const at = text.indexOf('{', index - root.startIndex);
        return at === -1 ? Infinity : at + root.startIndex;
    };
    const untilFirstBody = (node) => Math.min(damage.from, firstBodyEnd(node, braceAfter, lineOf, count));
    let tooDeep = false;
    const file = { unseen: new Set(), certain: damage.stray ? untilFirstBody(root) : damage.from };
    /** A `}` too many moves what a type declares into the type around it, and leaves neither with an error. */
    const certainIn = (node) => (damage.stray || (damage.unbalanced && node.hasError) ? untilFirstBody(node) : Infinity);
    const values = new Set();
    let budget = DAMAGED_TEXT_BUDGET * root.endIndex;
    const namesOf = (node) => {
        const text = node.text;
        count(text.length);
        return [...new Set((text.match(NAMES) ?? []).map(bare))];
    };
    /** What the text of a node may declare, whatever the tree says of it. */
    const declaredIn = (node) => {
        const text = node.text;
        count(text.length);
        for (const match of text.matchAll(DECLARED_IN_TEXT))
            file.unseen.add(bare(match[1]));
        for (const match of withoutProse(node, count).matchAll(AFTER_A_WORD))
            if (!BEFORE_A_USE.has(match[1]))
                file.unseen.add(bare(match[2]));
    };
    if (root.hasError)
        declaredIn(root);
    /** An `unseen` of a record, filled in as the names are met and written out at the end. */
    const unseenList = (from) => {
        const to = [];
        lists.push({ from, to });
        return to;
    };
    /** The declaration of a type, an alias, an associated type or a macro, and the scope of what is in it. */
    const declare = (node, kind, name, { place, sink }) => {
        const isType = SWIFT_TYPE_KINDS.has(node.type);
        const access = swiftAccess(node) ?? sink?.inherited ?? 'internal';
        const body = { unseen: new Set(), members: { list: [], seen: new Set() }, certain: certainIn(node) };
        if (isType && node.hasError) {
            budget -= node.endIndex - node.startIndex;
            if (budget < 0)
                return false;
            for (const found of namesOf(node))
                body.unseen.add(found);
        }
        if (kind === 'protocol')
            body.inherited = access;
        if (kind === 'enum')
            body.cases = access;
        declarations.push({
            key: swiftKey(swiftDeclaredAt(place, node, name, lineOf)),
            kind,
            access,
            alias: kind === 'typealias' ? aliasOf(node) : [],
            supers: isType || kind === 'associatedtype' ? swiftSupers(node) : [],
            params: kind === 'protocol' ? [] : swiftTypeParameters(node),
            members: body.members.list,
            unseen: unseenList(body.unseen),
        });
        const inner = swiftEnter(place, node, lineOf) ?? place;
        return isType ? { place: inner, sink: body } : { place: inner };
    };
    const extend = (node, scope) => {
        const name = swiftExtendedName(node);
        if (name === undefined) {
            declaredIn(node);
            return false;
        }
        const body = { unseen: new Set(), members: { list: [], seen: new Set() }, certain: certainIn(node) };
        const access = swiftAccess(node);
        if (access !== undefined)
            body.inherited = access;
        if (node.hasError)
            for (const found of namesOf(node))
                body.unseen.add(found);
        extensions.push({ name, selfTypes: swiftSelfTypes(node), supers: swiftSupers(node), members: body.members.list, unseen: unseenList(body.unseen) });
        return { place: swiftEnter(scope.place, node, lineOf), sink: body };
    };
    /** A function, a variable or a case that stands directly in a body. */
    const add = (node, found, sink) => {
        const own = swiftAccess(node);
        const access = found.kind === 'case' ? sink.cases ?? 'internal' : own ?? sink.inherited ?? 'internal';
        const ofType = sink.members !== undefined && found.kind !== 'case' && swiftStatic(node);
        for (const name of found.names) {
            const seen = `${name}\0${found.kind}\0${access}${ofType ? '\0static' : ''}`;
            if (sink.members) {
                if (!sink.members.seen.has(seen))
                    sink.members.list.push({ name, kind: found.kind, access, ...(ofType && { static: true }) });
                sink.members.seen.add(seen);
            }
            else if (!values.has(seen)) {
                values.add(seen);
                declarations.push({ key: swiftKey([name]), kind: found.kind === 'func' ? 'func' : 'value', access, alias: [], supers: [], params: [], members: [], unseen: [] });
            }
        }
    };
    walkScoped(root, { place: SWIFT_TOP, sink: file }, (node, scope) => {
        count();
        if (node.type === 'ERROR' || swiftDeadBranch(node))
            return false;
        if (node.type === 'import_declaration') {
            const found = swiftImport(node);
            if (found)
                imports.push(found);
            return false;
        }
        if (node.type === 'extension_declaration')
            return extend(node, scope);
        const { place, sink } = scope;
        if (swiftTooDeep(place, node)) {
            declaredIn(node);
            tooDeep = true;
            return false;
        }
        const kind = DECLARED_KINDS.get(node.type);
        const found = kind === undefined && sink === undefined ? undefined : declaredNames(node, count);
        if (found !== undefined) {
            if (sink !== undefined && sink.certain <= nameStart(node)) {
                for (const name of found.names)
                    file.unseen.add(name);
                return false;
            }
            if (kind !== undefined)
                return found.names.length === 0 ? false : declare(node, kind, found.names[0], scope);
            add(node, found, sink);
        }
        const next = swiftEnter(place, node, lineOf);
        return next && { place: next };
    });
    for (const { from, to } of lists)
        for (const name of from)
            to.push(name);
    return { damaged: root.hasError || tooDeep, unseen: [...file.unseen], imports, declarations, extensions };
}
/** What a `typealias` stands for, by written names. */
function aliasOf(node) {
    const type = node.childForFieldName('type');
    return type === null ? [] : swiftTypesNamed(type);
}
