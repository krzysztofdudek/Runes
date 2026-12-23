import { single } from './types.mjs';
import { swiftWritten } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftDeadBranch, swiftEnter, swiftName, swiftTypePath, swiftWithin } from './swift-syntax.mjs';
import { swiftBindings, swiftForCase, walkFields } from './swift-scope.mjs';
import { swiftImportUse } from './swift-imports.mjs';
import { swiftMacroUse } from './swift-macros.mjs';
import { swiftEnvironmentUse } from './swift-environment.mjs';
/** How many names of one dotted name are uses. A name longer than this is no code a person writes, and every further one would repeat all before it. */
const MOST_NAMES = 32;
/** The nodes of `#if` whose `condition` is that of the compiler, not code: among declarations and statements, among the cases of a `switch` and after a value. */
const CONDITIONAL = new Set(['if_directive', 'elseif_directive', 'conditional_switch_cases', 'conditional_postfix_block']);
/** The nodes of the branches `#if false` turns down among the cases of a `switch` or after a value (swiftDeadBranch knows the other places). The tree keeps all branches in one node, apart by the words `#elseif` and `#else`. */
function deadCases(node, count) {
    const out = new Set();
    let word = false;
    let dead = false;
    for (const child of node.children) {
        count();
        if (child === null)
            continue;
        if (!child.isNamed) {
            word = child.type === '#if' || child.type === '#elseif';
            dead = false;
            continue;
        }
        if (word)
            dead = child.text === 'false';
        else if (dead)
            out.add(child.id);
        word = false;
    }
    return out;
}
const CAPITALISED = /^_*\p{Lu}/u;
/** Where an `identifier` writes no expression: the fields, and the nodes it stands in. */
const NAMING_FIELDS = new Set(['name', 'member', 'label', 'local_name']);
const NAMING_PARENTS = new Set(['key_path_component', 'closure_signature', 'operator_declaration', 'precedencegroup_attribute', 'tuple_type_element', 'availability_argument', 'argument_label']);
/** Whether `node`, a child of the declaration of a type or of an extension, is written outside what it opens: the list after the colon, and of a type that is no protocol its type parameters and its `where` clause too. */
function writtenOutside(node, parent) {
    if (node.type === 'inheritance_clause')
        return SWIFT_TYPE_KINDS.has(parent.type) || parent.type === 'extension_declaration';
    return (node.type === 'generic_parameter_clause' || node.type === 'generic_where_clause') && SWIFT_TYPE_KINDS.has(parent.type) && parent.type !== 'protocol_declaration';
}
/** The name of a member as it is asked: `$total` is the projected value of the property `total`. */
const memberName = (node) => swiftName(node).replace(/^\$/, '');
/** The members a dotted name of an expression asks for: what follows one written small, or a projected value, is a member of a value. */
function uptoValue(members) {
    const value = members.findIndex((node) => !CAPITALISED.test(swiftName(node)));
    return (value === -1 ? members : members.slice(0, value + 1)).slice(0, MOST_NAMES).map((node) => ({ name: memberName(node), node }));
}
export function swiftUses(root, lineOf, count = () => { }) {
    const bindings = swiftBindings(root, lineOf, count);
    const out = [];
    const seen = new Set();
    /** Nodes a chain already read. */
    const read = new Set();
    /** Node id → the children `#if false` turns down, read once for each node of `#if`. */
    const turnedDown = new Map();
    const inDeadCases = (node, parent) => {
        if (parent.type !== 'conditional_switch_cases' && parent.type !== 'conditional_postfix_block')
            return false;
        let dead = turnedDown.get(parent.id);
        if (dead === undefined)
            turnedDown.set(parent.id, (dead = deadCases(parent, count)));
        return dead.has(node.id);
    };
    const add = (form, written, node, place, kind = 'type-ref') => {
        count();
        const within = swiftWithin(place);
        const line = lineOf(node);
        const once = `${form}\0${written}\0${within}\0${line}`;
        if (seen.has(once))
            return;
        seen.add(once);
        out.push(single({ kind: 'path', specifier: written, callForm: form, within }, kind, line));
    };
    const found = (use, place, kind) => {
        if (use)
            add(use.form, use.written, use.node, place, kind);
    };
    /** Every name of a dotted one, from the first that can stand alone. */
    const chain = (form, links, module, place, from = 0, kind) => {
        const names = [];
        for (let i = 0; i < Math.min(links.length, MOST_NAMES); i++) {
            count();
            names.push(links[i].name);
            if (i < from)
                continue;
            add(form, swiftWritten(names, module), links[i].node, place, i === 0 ? kind : undefined);
        }
    };
    const isBound = (name, node, position) => bindings.binds(name, node.startIndex, position);
    /** A written type: `A`, `M::A.B`, `Self.Row`, `[A].B`. */
    const type = (node, form, place, kind) => {
        // The names of a dotted type are read here once, not again as types of their own.
        const links = [];
        let base = node;
        while (base !== null && base.type === 'qualified_type') {
            const member = base.childForFieldName('member');
            if (member)
                links.push(member);
            base = base.childForFieldName('base');
            if (base)
                links.push(base);
        }
        for (const link of links)
            read.add(link.id);
        const path = swiftTypePath(node);
        if (path === undefined)
            return;
        const head = path.names[0];
        if (path.module === undefined && isBound(head.name, head.node, 'type'))
            return;
        // `[A].B` is `Swift.Array.B`: the file writes the type of the library with no name. `Self` alone gives nothing.
        chain(form, path.names, path.module, place, head.node.id === path.names[1]?.node.id ? 2 : head.name === 'Self' ? 1 : 0, kind);
    };
    /** A dotted name that begins an expression, read from its last member down. */
    const expression = (node, place, called, form = 'swift-value') => {
        const members = [];
        let head = node;
        for (;;) {
            count();
            if (head?.type === 'member_expression') {
                const member = head.childForFieldName('member');
                // `Outer.Pair.0.x`: a place in a tuple is a value, and what follows it no name of a type.
                if (member?.type === 'identifier')
                    members.push(member);
                else
                    members.length = 0;
                read.add(head.id);
                head = head.childForFieldName('base');
            }
            else if (head?.type === 'specialized_expression') {
                read.add(head.id);
                head = head.childForFieldName('base');
            }
            else
                break;
        }
        if (head === null)
            return;
        read.add(head.id);
        members.reverse();
        let module;
        let first;
        if (head.type === 'identifier')
            first = { name: swiftName(head), node: head };
        else if (head.type === 'module_qualified_name') {
            const name = head.childForFieldName('name');
            const selector = head.namedChildren.find((child) => child?.type === 'module_selector')?.childForFieldName('name');
            if (!name || !selector)
                return;
            module = swiftName(selector);
            first = { name: swiftName(name), node: name };
        }
        else if (head.type === 'self_expression' && head.text === 'Self')
            first = { name: 'Self', node: head };
        else
            return;
        if (!CAPITALISED.test(first.name))
            return;
        const own = first.name === 'Self';
        // `Self.self` is `Self` alone.
        if (own && members[0]?.text === 'self')
            return;
        if (module === undefined && isBound(first.name, first.node, 'value'))
            return;
        chain(form, [first, ...uptoValue(members)], module, place, own ? 1 : 0, called && members.length === 0 ? 'construct' : undefined);
    };
    /** A name in a pattern of `case` or after `\`, with the names that follow it. */
    const rooted = (form, start, further, place) => {
        const path = swiftTypePath(start);
        for (let node = start; node !== null; node = node.type === 'qualified_type' ? node.childForFieldName('base') : null) {
            read.add(node.id);
            const member = node.type === 'qualified_type' ? node.childForFieldName('member') : null;
            if (member)
                read.add(member.id);
        }
        if (path === undefined)
            return;
        const head = path.names[0];
        if (path.module === undefined && isBound(head.name, head.node, 'value'))
            return;
        // `\Order.Type.shared` names a member of the type itself, `\Self.self` is `Self` alone.
        const type = form === 'swift-key-path' ? further.findIndex((node) => !CAPITALISED.test(node.text) || node.text === 'Type') : -1;
        if (further[type]?.text === 'Type') {
            form = 'swift-value';
            further = [...further.slice(0, type), ...further.slice(type + 1)];
        }
        if (head.name === 'Self' && further[0]?.text === 'self')
            return;
        chain(form, [...path.names, ...uptoValue(further)], path.module, place, head.name === 'Self' ? 1 : 0);
    };
    walkFields(root, { place: SWIFT_TOP, head: SWIFT_TOP, binding: false }, (node, around, field, parent) => {
        count();
        const kind = node.type;
        if (kind === 'ERROR' || swiftDeadBranch(node))
            return false;
        if (parent !== undefined && ((field === 'condition' && CONDITIONAL.has(parent.type)) || inDeadCases(node, parent)))
            return false;
        if (kind === 'import_declaration') {
            found(swiftImportUse(node), SWIFT_TOP, 'import');
            return false;
        }
        let { place, binding, objc } = around;
        if (node.id === around.extended || (parent !== undefined && writtenOutside(node, parent)))
            place = around.head;
        // The whole pattern of a declaration, of `if let` or of `for` names what it binds.
        if ((field === 'pattern' && (parent?.type === 'pattern_binding' || parent?.type === 'optional_binding_condition')) || (field === null && parent?.type === 'for_statement' && !swiftForCase(parent)))
            binding = true;
        if (kind === 'attribute') {
            const name = node.childForFieldName('name');
            const last = name === null ? undefined : swiftTypePath(name)?.names.at(-1)?.name;
            // An attribute that starts with a small letter is the language's own, with its arguments.
            if (name === null || last === undefined || !CAPITALISED.test(last))
                return false;
            // What stands before a declaration is written outside it.
            place = around.head;
            type(name, 'swift-attribute', place);
            read.add(name.id);
            found(swiftEnvironmentUse(node), place);
        }
        else if (kind === 'type_identifier' || kind === 'qualified_type') {
            if (!read.has(node.id)) {
                const extended = node.id === around.extended;
                type(node, extended ? 'swift-extended' : 'swift-type', place, parent?.type === 'inheritance_clause' ? 'extends' : undefined);
            }
        }
        else if (kind === 'macro_expansion') {
            found(swiftMacroUse(node), place, 'call');
            const macro = node.childForFieldName('name')?.text;
            objc = macro === 'keyPath' ? 'property' : macro === 'selector' ? 'selector' : undefined;
        }
        else if (kind === 'argument') {
            const label = node.childForFieldName('label')?.text;
            if (objc === 'selector' && (label === 'getter' || label === 'setter'))
                objc = 'property';
        }
        else if (kind === 'call_expression') {
            found(swiftEnvironmentUse(node), place);
        }
        else if (kind === 'member_expression' || kind === 'specialized_expression' || kind === 'module_qualified_name') {
            if (!read.has(node.id))
                expression(node, place, field === 'function', objc === 'property' ? 'swift-key-path' : 'swift-value');
        }
        else if (kind === 'identifier') {
            const naming = (field !== null && NAMING_FIELDS.has(field)) || (parent !== undefined && NAMING_PARENTS.has(parent.type)) || (parent?.type === 'capture_item' && parent.namedChild(0)?.id === node.id);
            if (!naming && !binding)
                expression(node, place, field === 'function', objc === 'property' ? 'swift-key-path' : 'swift-value');
        }
        else if (kind === 'key_path_expression') {
            const start = node.namedChild(0);
            if (start?.type === 'type_identifier') {
                const further = [];
                for (const component of node.namedChildren.slice(1)) {
                    const name = component?.namedChild(0);
                    if (name?.type !== 'identifier')
                        break;
                    further.push(name);
                }
                rooted('swift-key-path', start, further, place);
            }
        }
        else if (kind === 'enum_case_pattern') {
            const start = node.namedChildren.find((child) => child?.type === 'type_identifier' || child?.type === 'qualified_type');
            const name = node.childForFieldName('name');
            if (start)
                rooted('swift-value', start, name ? [name] : [], place);
        }
        else if (kind === 'value_binding_pattern') {
            binding = true;
        }
        const entered = swiftEnter(place, node, lineOf) ?? place;
        const extended = kind === 'extension_declaration' ? node.childForFieldName('type')?.id : around.extended;
        return { place: entered, binding, extended, head: place, objc };
    });
    return out;
}
