import { walkScoped } from './scope-walk.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftAttributes, swiftEnter, swiftName, swiftTypeParameters } from './swift-syntax.mjs';
/** Visits `root` and every node below it in document order, without recursion. The visitor gives the scope of the node's children, or `false` to pass them over. */
export function walkFields(root, initial, visit) {
    const cursor = root.walk();
    try {
        const scopes = [initial];
        const nodes = [];
        let depth = 0;
        for (;;) {
            const node = cursor.currentNode;
            nodes[depth] = node;
            const below = visit(node, scopes[depth], cursor.currentFieldName, nodes[depth - 1]);
            if (below !== false && cursor.gotoFirstChild()) {
                scopes[++depth] = below;
                continue;
            }
            while (depth > 0 && !cursor.gotoNextSibling()) {
                cursor.gotoParent();
                depth--;
            }
            if (depth === 0)
                return;
        }
    }
    finally {
        cursor.delete();
    }
}
/** `for case …`: its pattern is that of a `case`, where only a name under `let` or `var` is bound. */
export const swiftForCase = (node) => node.children.some((child) => child?.type === 'case');
/** The names a pattern binds. With `all` false only those under a `let` or a `var`: the other names of a `case` pattern are values it is matched against. */
function bound(pattern, all) {
    const out = [];
    walkFields(pattern, all ? 'bound' : 'matched', (node, state, field) => {
        if (node.type === 'identifier') {
            if (state === 'bound' && field !== 'name' && field !== 'label')
                out.push(swiftName(node));
            return false;
        }
        // `x as (Order: Int)`: the label of a type binds nothing.
        if (node.type.endsWith('_type'))
            return false;
        return node.type === 'value_binding_pattern' ? 'bound' : state;
    });
    return out;
}
/** The names a parameter binds. A property wrapper on it adds its storage, `_x`, and a parameter of a closure written `$x` binds `x` and `_x`. */
function parameterNames(parameter) {
    const node = parameter.type === 'identifier' ? parameter : parameter.childForFieldName('local_name') ?? parameter.childForFieldName('name');
    if (node === null)
        return [];
    const name = swiftName(node);
    const bare = name.replace(/^\$/, '');
    return bare !== name || swiftAttributes(parameter).length > 0 ? [bare, `_${bare}`] : [bare];
}
/** Name → the spans it holds in. They are put in order and merged once, by `settle`, before the first question. */
class Spans {
    spans = new Map();
    add(name, from, to) {
        let list = this.spans.get(name);
        if (list === undefined)
            this.spans.set(name, (list = []));
        list.push([from, to]);
    }
    has(name, at) {
        const list = this.spans.get(name);
        if (list === undefined)
            return false;
        let low = 0;
        let high = list.length - 1;
        while (low <= high) {
            const mid = (low + high) >> 1;
            const [from, to] = list[mid];
            if (at < from)
                high = mid - 1;
            else if (at >= to)
                low = mid + 1;
            else
                return true;
        }
        return false;
    }
    settle() {
        for (const [name, list] of this.spans) {
            // A span lies in another or apart from it, and two that start at one place are one, so a span that starts in the last one adds nothing.
            list.sort((a, b) => a[0] - b[0]);
            const out = [];
            for (const span of list)
                if (out.length === 0 || span[0] >= out[out.length - 1][1])
                    out.push(span);
            this.spans.set(name, out);
        }
    }
}
/** Where the names a statement or a declaration binds hold: the body, of an `if` its first one, of a macro its definition. */
const bodyOf = (node) => node.childForFieldName('consequence') ?? node.childForFieldName('body') ?? node.childForFieldName('definition');
const BLOCKS = new Set(['code_block', 'closure_expression', 'switch_case']);
export function swiftBindings(root, lineOf, count = () => { }) {
    const types = new Spans();
    const values = new Spans();
    const each = (names, from, to) => {
        for (const name of names) {
            count();
            values.add(name, from, to);
        }
    };
    /** What `if`, `while` and `guard` bind: from the end of the condition that binds to `to`. */
    const conditions = (node, to) => {
        const list = node.childForFieldName('conditions');
        for (const condition of list?.namedChildren ?? []) {
            if (condition?.type === 'optional_binding_condition') {
                const pattern = condition.childForFieldName('pattern');
                if (pattern)
                    each(bound(pattern, true), condition.endIndex, to);
            }
            else if (condition?.type === 'case_condition') {
                const pattern = condition.namedChild(0);
                if (pattern)
                    each(bound(pattern, false), condition.endIndex, to);
            }
        }
    };
    const bind = (node, scope) => {
        for (const name of swiftTypeParameters(node))
            types.add(name, node.startIndex, node.endIndex);
        const type = node.type;
        if (type === 'if_statement' || type === 'if_expression' || type === 'while_statement') {
            const body = bodyOf(node);
            if (body)
                conditions(node, body.endIndex);
        }
        else if (type === 'guard_statement') {
            conditions(node, scope.end);
        }
        else if (type === 'for_statement') {
            const body = node.childForFieldName('body');
            const pattern = node.namedChildren.find((child) => child !== null && (child.type === 'identifier' || child.type.endsWith('pattern')));
            if (body && pattern) {
                const where = node.childForFieldName('condition');
                const names = bound(pattern, !swiftForCase(node));
                each(names, body.startIndex, body.endIndex);
                if (where)
                    each(names, where.startIndex, where.endIndex);
            }
        }
        else if (type === 'switch_case' || type === 'catch_clause') {
            for (const item of node.namedChildren) {
                const pattern = item?.childForFieldName('pattern');
                if (pattern)
                    each(bound(pattern, false), pattern.endIndex, node.endIndex);
            }
        }
        else if (type === 'closure_expression') {
            const signature = node.namedChildren.find((child) => child?.type === 'closure_signature');
            if (signature)
                closureNames(signature, node.endIndex);
        }
        else if (type === 'function_declaration' || type === 'initializer_declaration' || type === 'subscript_declaration' || type === 'macro_declaration') {
            const body = bodyOf(node);
            const parameters = node.childForFieldName('parameters');
            if (body && parameters) {
                for (const parameter of parameters.namedChildren)
                    if (parameter)
                        each(parameterNames(parameter), body.startIndex, body.endIndex);
            }
        }
        else if (type === 'accessor_declaration') {
            const name = node.namedChildren.find((child) => child?.type === 'identifier');
            if (name)
                each([swiftName(name)], node.startIndex, node.endIndex);
        }
        // The storage of a wrapped property, `_x`, is written by nobody: a member of a type has one too.
        if (swiftAttributes(node).length > 0)
            each(variableNames(node).map((name) => `_${name}`), scope.start, scope.end);
        if (scope.place.local)
            local(node, scope);
    };
    const variableNames = (node) => node.namedChildren.flatMap((binding) => {
        const pattern = binding?.childForFieldName('pattern');
        return pattern ? bound(pattern, true) : [];
    });
    const closureNames = (signature, to) => {
        const from = signature.endIndex;
        for (const child of signature.namedChildren) {
            if (child === null)
                continue;
            if (child.type === 'identifier')
                each(parameterNames(child), from, to);
            else if (child.type === 'capture_list') {
                for (const item of child.namedChildren) {
                    const name = item?.namedChild(0);
                    if (name)
                        each([swiftName(name)], from, to);
                }
            }
            else if (child.type === 'closure_parameter_clause') {
                for (const parameter of child.namedChildren)
                    if (parameter)
                        each(parameterNames(parameter), from, to);
            }
        }
    };
    /** A declaration written in code: the block knows its name. */
    const local = (node, scope) => {
        if (node.type === 'constant_declaration' || node.type === 'variable_declaration') {
            each(variableNames(node), scope.start, scope.end);
            return;
        }
        const isType = SWIFT_TYPE_KINDS.has(node.type) || node.type === 'typealias_declaration';
        if (!isType && node.type !== 'function_declaration')
            return;
        const name = node.childForFieldName('name');
        if (name === null)
            return;
        (isType ? types : values).add(swiftName(name), scope.start, scope.end);
    };
    walkScoped(root, { place: SWIFT_TOP, start: 0, end: Infinity }, (node, scope) => {
        count();
        bind(node, scope);
        const place = swiftEnter(scope.place, node, lineOf) ?? scope.place;
        if (BLOCKS.has(node.type))
            return { place, start: node.startIndex, end: node.endIndex };
        return { ...scope, place };
    });
    types.settle();
    values.settle();
    return { binds: (name, at, position) => types.has(name, at) || (position === 'value' && values.has(name, at)) };
}
