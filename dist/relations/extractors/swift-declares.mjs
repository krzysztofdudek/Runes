import { walk } from '../../ast/walk.mjs';
import { walkScoped } from './scope-walk.mjs';
import { swiftKey } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftAccess, swiftDeadBranch, swiftDeclaredAt, swiftEnter, swiftExtendedName, swiftImport, swiftName, swiftSupers, swiftTypeParameters, swiftTypesNamed } from './swift-syntax.mjs';
/** How many times over the text of the file is scanned for the names of damaged types, one inside another. */
const DAMAGED_TEXT_BUDGET = 4;
const NAMES = /`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*/gu;
const DECLARED_IN_TEXT = /(?<![\p{L}\p{N}_])(?:struct|class|enum|actor|protocol|typealias|associatedtype|macro|func|let|var)\s+(`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*)/gu;
const bare = (name) => (name.length > 2 && name.startsWith('`') ? name.slice(1, -1) : name);
const DECLARED_KINDS = new Map([...SWIFT_TYPE_KINDS, ['typealias_declaration', 'typealias'], ['associatedtype_declaration', 'associatedtype'], ['macro_declaration', 'macro']]);
/** The end of the first declaration or statement of the file that has a body, below the containers of declarations. */
function firstBodyEnd(root, lineOf, count) {
    let end = Infinity;
    walk(root, (node) => {
        count();
        if (end !== Infinity)
            return false;
        if (node.id === root.id || swiftEnter(SWIFT_TOP, node, lineOf) === undefined)
            return true;
        if (node.text.includes('{'))
            end = node.endIndex;
        return false;
    });
    return end;
}
/** Where what a damaged file declares stops being certain. */
function certainUntil(root, lineOf, count) {
    let from = Infinity;
    let open = 0;
    let stray = false;
    walkScoped(root, 'top', (node, at) => {
        count();
        if (node.type !== 'ERROR' && !node.isMissing)
            return node.hasError && (at === 'top' && swiftEnter(SWIFT_TOP, node, lineOf) === undefined ? 'top' : 'inside');
        from = Math.min(from, node.startIndex);
        if (at === 'top') {
            for (const child of node.children) {
                if (child?.type === '{')
                    open++;
                else if (child?.type === '}' && --open < 0)
                    stray = true;
            }
        }
        return false;
    });
    return stray ? Math.min(from, firstBodyEnd(root, lineOf, count)) : from;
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
    const file = { unseen: new Set(), damaged: root.hasError };
    const certain = root.hasError ? certainUntil(root, lineOf, count) : Infinity;
    const values = new Set();
    let budget = DAMAGED_TEXT_BUDGET * root.endIndex;
    const namesOf = (node) => {
        const text = node.text;
        count(text.length);
        return [...new Set((text.match(NAMES) ?? []).map(bare))];
    };
    /** What a text may declare, whatever the tree says of it. */
    const declaredIn = (text) => {
        count(text.length);
        for (const match of text.matchAll(DECLARED_IN_TEXT))
            file.unseen.add(bare(match[1]));
    };
    if (root.hasError)
        declaredIn(root.text);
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
        const body = { unseen: new Set(), members: { list: [], seen: new Set() }, damaged: node.hasError };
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
            declaredIn(node.text);
            return false;
        }
        const body = { unseen: new Set(), members: { list: [], seen: new Set() }, damaged: node.hasError };
        const access = swiftAccess(node);
        if (access !== undefined)
            body.inherited = access;
        if (node.hasError)
            for (const found of namesOf(node))
                body.unseen.add(found);
        extensions.push({ name, supers: swiftSupers(node), members: body.members.list, unseen: unseenList(body.unseen) });
        return { place: swiftEnter(scope.place, node, lineOf), sink: body };
    };
    /** A function, a variable or a case that stands directly in a body. */
    const add = (node, found, sink) => {
        const own = swiftAccess(node);
        const access = found.kind === 'case' ? sink.cases ?? 'internal' : own ?? sink.inherited ?? 'internal';
        for (const name of found.names) {
            const seen = `${name}\0${found.kind}\0${access}`;
            if (sink.members) {
                if (!sink.members.seen.has(seen))
                    sink.members.list.push({ name, kind: found.kind, access });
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
        const kind = DECLARED_KINDS.get(node.type);
        const found = kind === undefined && sink === undefined ? undefined : declaredNames(node, count);
        if (found !== undefined) {
            if (sink?.damaged && certain <= nameStart(node)) {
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
    return { damaged: root.hasError, unseen: [...file.unseen], imports, declarations, extensions };
}
/** What a `typealias` stands for, by written names. */
function aliasOf(node) {
    const type = node.childForFieldName('type');
    return type === null ? [] : swiftTypesNamed(type);
}
