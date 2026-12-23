import { walk } from '../../ast/walk.mjs';
import { walkScoped } from './scope-walk.mjs';
import { swiftKey } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftAccess, swiftDeadBranch, swiftDeclaredAt, swiftEnter, swiftExtendedName, swiftImport, swiftName, swiftSupers, swiftTypeParameters, swiftTypesNamed } from './swift-syntax.mjs';
/** How many times over the text of the file is scanned for the names of damaged types inside other types. */
const NESTED_TEXT_BUDGET = 4;
const NAMES = /`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*/gu;
const NAMED_IN_ERROR = /(?<![\p{L}\p{N}_])(?:struct|class|enum|actor|protocol|typealias)\s+(`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*)/gu;
const bare = (name) => (name.length > 2 && name.startsWith('`') ? name.slice(1, -1) : name);
/** Where the first error or missing token starts, and the names that follow a keyword of a type in the text of an error. */
function damageOf(root, count) {
    const out = { from: Infinity, named: [] };
    walk(root, (node) => {
        count();
        if (node.type !== 'ERROR' && !node.isMissing)
            return node.hasError;
        out.from = Math.min(out.from, node.startIndex);
        if (node.type !== 'ERROR')
            return false;
        const text = node.text;
        count(text.length);
        for (const match of text.matchAll(NAMED_IN_ERROR))
            out.named.push(bare(match[1]));
        return false;
    });
    return out;
}
/** The names a pattern of `let` or `var` binds, in the order written. */
function patternNames(pattern, count) {
    const out = [];
    const queue = [pattern];
    for (let i = 0; i < queue.length; i++) {
        const node = queue[i];
        count();
        if (node.type === 'identifier')
            out.push(swiftName(node));
        else
            for (const child of node.namedChildren)
                if (child !== null && child.type !== 'type_annotation')
                    queue.push(child.childForFieldName('pattern') ?? child);
    }
    return out;
}
/** The names a declaration of functions or variables declares, or of the cases of an `enum`. */
function declaredNames(node, count) {
    if (node.type === 'function_declaration') {
        const name = node.childForFieldName('name');
        return { names: name === null || name.text === '' ? [] : [swiftName(name)], kind: 'func' };
    }
    if (node.type === 'constant_declaration' || node.type === 'variable_declaration') {
        const names = [];
        for (const binding of node.namedChildren) {
            const pattern = binding?.type === 'pattern_binding' ? binding.childForFieldName('pattern') : null;
            if (pattern)
                names.push(...patternNames(pattern, count));
        }
        return { names: names.filter((n) => n !== ''), kind: 'value' };
    }
    if (node.type !== 'enum_case_declaration')
        return undefined;
    const names = [];
    for (const item of node.namedChildren) {
        const name = item?.type === 'enum_case' ? item.childForFieldName('name') : null;
        if (name && name.text !== '')
            names.push(swiftName(name));
    }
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
/** An error before the name: the declaration may be of another kind or place than it reads. */
const brokenHead = (node, name) => node.hasError && node.children.some((child) => child !== null && (child.type === 'ERROR' || child.isMissing) && child.startIndex < name);
const DECLARED_KINDS = new Map([...SWIFT_TYPE_KINDS, ['typealias_declaration', 'typealias'], ['associatedtype_declaration', 'associatedtype'], ['macro_declaration', 'macro']]);
export function swiftFileFacts(root, lineOf, count = () => { }) {
    const imports = [];
    const declarations = [];
    const extensions = [];
    const lists = [];
    const file = { unseen: new Set() };
    const damage = root.hasError ? damageOf(root, count) : { from: Infinity, named: [] };
    for (const name of damage.named)
        file.unseen.add(name);
    const values = new Set();
    let budget = NESTED_TEXT_BUDGET * root.endIndex;
    const namesOf = (node) => {
        const text = node.text;
        count(text.length);
        return [...new Set((text.match(NAMES) ?? []).map(bare))];
    };
    /** An `unseen` of a record, filled in as the names are met and written out at the end. */
    const unseenList = (from) => {
        const to = [];
        lists.push({ from, to });
        return to;
    };
    /** The declaration of a type, an alias, an associated type or a macro, and the scope of what is in it. */
    const declare = (node, kind, scope) => {
        const nameNode = node.childForFieldName('name');
        if (nameNode === null || nameNode.text === '')
            return false;
        const name = swiftName(nameNode);
        const isType = SWIFT_TYPE_KINDS.has(node.type);
        const inner = swiftEnter(scope.place, node, lineOf) ?? scope.place;
        if (scope.possible || scope.place.lost) {
            file.unseen.add(name);
            return { place: inner, possible: true };
        }
        const sink = scope.sink;
        const access = swiftAccess(node) ?? sink?.inherited ?? 'internal';
        const body = { unseen: new Set(), members: { list: [], seen: new Set() } };
        if (isType && node.hasError) {
            const nested = scope.place.key.length > 0;
            const length = node.endIndex - node.startIndex;
            if (nested && length > budget) {
                (sink ?? file).unseen.add(name);
                return false;
            }
            if (nested)
                budget -= length;
            for (const found of namesOf(node))
                body.unseen.add(found);
        }
        if (kind === 'protocol')
            body.inherited = access;
        if (kind === 'enum')
            body.cases = access;
        declarations.push({
            key: swiftKey(swiftDeclaredAt(scope.place, node, name, lineOf)),
            kind,
            access,
            alias: kind === 'typealias' ? aliasOf(node) : [],
            supers: isType || kind === 'associatedtype' ? swiftSupers(node) : [],
            params: kind === 'protocol' ? [] : swiftTypeParameters(node),
            members: body.members.list,
            unseen: unseenList(body.unseen),
        });
        return isType ? { place: inner, sink: body, possible: false } : { place: inner, possible: false };
    };
    const extend = (node, scope) => {
        const name = swiftExtendedName(node);
        const inner = swiftEnter(scope.place, node, lineOf);
        if (name === undefined || scope.possible)
            return { place: inner, possible: true };
        const body = { unseen: new Set(), members: { list: [], seen: new Set() } };
        const access = swiftAccess(node);
        if (access !== undefined)
            body.inherited = access;
        if (node.hasError)
            for (const found of namesOf(node))
                body.unseen.add(found);
        extensions.push({ name, supers: swiftSupers(node), members: body.members.list, unseen: unseenList(body.unseen) });
        return { place: inner, sink: body, possible: false };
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
            else if (found.kind !== 'case' && !values.has(seen)) {
                values.add(seen);
                declarations.push({ key: swiftKey([name]), kind: found.kind === 'func' ? 'func' : 'value', access, alias: [], supers: [], params: [], members: [], unseen: [] });
            }
        }
    };
    walkScoped(root, { place: SWIFT_TOP, sink: file, possible: false }, (node, scope) => {
        count();
        if (node.type === 'ERROR' || swiftDeadBranch(node))
            return false;
        if (node.type === 'import_declaration') {
            const found = scope.sink === file ? swiftImport(node) : undefined;
            if (found)
                imports.push(found);
            return false;
        }
        if (node.type === 'extension_declaration')
            return extend(node, scope);
        const kind = DECLARED_KINDS.get(node.type);
        const sink = scope.sink;
        const declaring = kind !== undefined || node.type === 'function_declaration' || node.type === 'constant_declaration' || node.type === 'variable_declaration' || node.type === 'enum_case_declaration';
        let here = scope;
        if (declaring && !scope.possible) {
            const name = nameStart(node);
            const broken = brokenHead(node, name);
            if (broken || (sink === file && damage.from <= name)) {
                here = { ...scope, possible: true };
                if (node.startIndex < damage.from || broken)
                    for (const found of namesOf(node))
                        (sink ?? file).unseen.add(found);
            }
        }
        if (kind !== undefined)
            return declare(node, kind, here);
        const found = sink === undefined && !here.possible ? undefined : declaredNames(node, count);
        if (found !== undefined) {
            if (here.possible)
                for (const name of found.names)
                    file.unseen.add(name);
            else
                add(node, found, sink);
        }
        const next = swiftEnter(scope.place, node, lineOf);
        if (next === undefined)
            return here === scope ? undefined : here;
        return { place: next, possible: here.possible };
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
