/**
 * The uses of one Swift file: the names in the place of a type, at the start of an expression, after `extension` and in an attribute, and what swift-imports.mts, swift-macros.mts and swift-environment.mts find (docs/languages/swift.md, "What is a use" and "No use"). It reads the tree alone.
 *
 * Nothing is read under an `ERROR` node, in a branch of `#if false` or in the condition of `#if`. A name the file binds itself at that place is no use (swift-scope.mts).
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
import type { DepKind, DetectedDep, TargetHint } from './types.mjs';
import { single } from './types.mjs';
import { swiftWritten } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftDeadBranch, swiftEnter, swiftName, swiftTypePath, swiftWithin, type SwiftNamePart, type SwiftPlace } from './swift-syntax.mjs';
import { swiftBindings, walkFields, type SwiftForm, type SwiftFound } from './swift-scope.mjs';
import { swiftImportUse } from './swift-imports.mjs';
import { swiftMacroUse } from './swift-macros.mjs';
import { swiftEnvironmentUse } from './swift-environment.mjs';

/** How many names of one dotted name are uses. A name longer than this is no code a person writes, and every further one would repeat all before it. */
const MOST_NAMES = 32;

/** The nodes of `#if` whose `condition` is that of the compiler, not code: among declarations and statements, among the cases of a `switch` and after a value. */
const CONDITIONAL: ReadonlySet<string> = new Set(['if_directive', 'elseif_directive', 'conditional_switch_cases', 'conditional_postfix_block']);

/** The nodes of the branches `#if false` turns down among the cases of a `switch` or after a value (swiftDeadBranch knows the other places). The tree keeps all branches in one node, apart by the words `#elseif` and `#else`. */
function deadCases(node: Node): Set<number> {
  const out = new Set<number>();
  let word = false;
  let dead = false;
  for (const child of node.children) {
    if (child === null) continue;
    if (!child.isNamed) {
      word = child.type === '#if' || child.type === '#elseif';
      if (word || child.type === '#else') dead = false;
      continue;
    }
    if (word) dead = child.type === 'boolean_literal' && child.text === 'false';
    else if (dead) out.add(child.id);
    word = false;
  }
  return out;
}

const CAPITALISED = /^_*\p{Lu}/u;

/** Where an `identifier` writes no expression: the fields, and the nodes it stands in. */
const NAMING_FIELDS: ReadonlySet<string> = new Set(['name', 'member', 'label', 'local_name']);
const NAMING_PARENTS: ReadonlySet<string> = new Set(['import_path', 'key_path_component', 'closure_signature', 'accessor_declaration', 'operator_declaration', 'precedencegroup_attribute', 'tuple_type_element', 'availability_argument', 'argument_label', 'capture_list']);

interface Around {
  place: SwiftPlace;
  /** Below `let` or `var`: an identifier of a pattern names what it binds. */
  binding: boolean;
  /** The extended type of the extension around, by node id: it is written outside the extension. */
  extended?: number | undefined;
  /** The place the head of the declaration around is written in. */
  head: SwiftPlace;
}

/** A name of a chain: what is written and the node whose line it has. */
type Link = SwiftNamePart;

export function swiftUses(root: Node, lineOf: LineOf, count: () => void = () => {}): DetectedDep[] {
  const bindings = swiftBindings(root, lineOf, count);
  const out: DetectedDep[] = [];
  const seen = new Set<string>();
  /** Nodes a chain already read. */
  const read = new Set<number>();

  /** Node id → the children `#if false` turns down, read once for each node of `#if`. */
  const turnedDown = new Map<number, Set<number>>();
  const inDeadCases = (node: Node, parent: Node): boolean => {
    if (parent.type !== 'conditional_switch_cases' && parent.type !== 'conditional_postfix_block') return false;
    let dead = turnedDown.get(parent.id);
    if (dead === undefined) turnedDown.set(parent.id, (dead = deadCases(parent)));
    return dead.has(node.id);
  };

  const add = (form: SwiftForm, written: string, node: Node, place: SwiftPlace, kind: DepKind = 'type-ref'): void => {
    count();
    const within = swiftWithin(place);
    const line = lineOf(node);
    const once = `${form}\0${written}\0${within}\0${line}`;
    if (seen.has(once)) return;
    seen.add(once);
    // The shape docs/architecture.md gives the hint of Swift; types.mts learns its forms and `within` with the whole path.
    out.push(single({ kind: 'path', specifier: written, callForm: form, within } as unknown as TargetHint, kind, line));
  };
  const found = (use: SwiftFound | undefined, place: SwiftPlace, kind?: DepKind): void => {
    if (use) add(use.form, use.written, use.node, place, kind);
  };

  /** Every name of a dotted one, from the first that can stand alone. */
  const chain = (form: SwiftForm, links: readonly Link[], module: string | undefined, place: SwiftPlace, from = 0, kind?: DepKind): void => {
    const names: string[] = [];
    for (let i = 0; i < Math.min(links.length, MOST_NAMES); i++) {
      count();
      names.push(links[i]!.name);
      if (i < from) continue;
      add(form, swiftWritten(names, module), links[i]!.node, place, i === 0 ? kind : undefined);
    }
  };

  const isBound = (name: string, node: Node, position: 'type' | 'value'): boolean => bindings.binds(name, node.startIndex, position);

  /** A written type: `A`, `M::A.B`, `Self.Row`, `[A].B`. */
  const type = (node: Node, form: SwiftForm, place: SwiftPlace, kind?: DepKind): void => {
    // The names of a dotted type are read here once, not again as types of their own.
    const links: Node[] = [];
    let base: Node | null = node;
    while (base !== null && base.type === 'qualified_type') {
      const member: Node | null = base.childForFieldName('member');
      if (member) links.push(member);
      base = base.childForFieldName('base');
      if (base) links.push(base);
    }
    for (const link of links) read.add(link.id);
    let path = swiftTypePath(node);
    let from = 0;
    if (path === undefined) {
      // `Self` is a word of the language and has no name of its own.
      if (node.type !== 'qualified_type' || base?.type !== 'type_identifier' || base.text !== 'Self') return;
      const members = links.filter((link) => link.type === 'type_identifier' && link.childForFieldName('name') !== null).reverse();
      path = { names: [{ name: 'Self', node: base }, ...members.map((m) => ({ name: swiftName(m.childForFieldName('name')!), node: m }))] };
      from = 1;
    } else if (base !== null && base.type !== 'type_identifier') {
      // `[A].B` is `Swift.Array.B`: the file writes the type of the library with no name.
      from = 2;
    }
    const head = path.names[0]!;
    if (from === 0 && path.module === undefined && (head.name === 'Self' ? path.names.length === 1 : isBound(head.name, head.node, 'type'))) return;
    if (from === 0 && head.name === 'Self') from = 1;
    chain(form, path.names, path.module, place, from, kind);
  };

  /** A dotted name that begins an expression, read from its last member down. */
  const expression = (node: Node, place: SwiftPlace, called: boolean): void => {
    const members: Link[] = [];
    let head: Node | null = node;
    for (;;) {
      count();
      if (head?.type === 'member_expression') {
        const member: Node | null = head.childForFieldName('member');
        if (member) members.push({ name: swiftName(member), node: member });
        else members.length = 0;
        read.add(head.id);
        head = head.childForFieldName('base');
      } else if (head?.type === 'specialized_expression') {
        read.add(head.id);
        head = head.childForFieldName('base');
      } else break;
    }
    if (head === null) return;
    read.add(head.id);
    members.reverse();
    let module: string | undefined;
    let first: Link;
    if (head.type === 'identifier') first = { name: swiftName(head), node: head };
    else if (head.type === 'module_qualified_name') {
      const name = head.childForFieldName('name');
      const selector = head.namedChildren.find((child) => child?.type === 'module_selector')?.childForFieldName('name');
      if (!name || !selector) return;
      module = swiftName(selector);
      first = { name: swiftName(name), node: name };
    } else if (head.type === 'self_expression' && head.text === 'Self') first = { name: 'Self', node: head };
    else {
      read.delete(head.id);
      return;
    }
    if (!CAPITALISED.test(first.name)) return;
    const own = first.name === 'Self';
    if (own && members.length === 0) return;
    if (!own && module === undefined && isBound(first.name, first.node, 'value')) return;
    // What follows a member written small is a member of a value.
    const small = members.findIndex((m) => !CAPITALISED.test(m.name));
    const links = [first, ...(small === -1 ? members : members.slice(0, small + 1))];
    chain('swift-value', links, module, place, own ? 1 : 0, called && members.length === 0 ? 'construct' : undefined);
  };

  /** A name in a pattern of `case` or after `\`, with the names that follow it. */
  const rooted = (start: Node, further: readonly Node[], place: SwiftPlace): void => {
    const path = swiftTypePath(start);
    for (let node: Node | null = start; node !== null; node = node.type === 'qualified_type' ? node.childForFieldName('base') : null) {
      read.add(node.id);
      const member = node.type === 'qualified_type' ? node.childForFieldName('member') : null;
      if (member) read.add(member.id);
    }
    const self = start.type === 'type_identifier' && start.text === 'Self';
    const names: Link[] = self ? [{ name: 'Self', node: start }] : path?.names ?? [];
    const head = names[0];
    if (head === undefined || (!self && path?.module === undefined && isBound(head.name, head.node, 'value'))) return;
    const links = [...names, ...further.slice(0, MOST_NAMES).map((n) => ({ name: swiftName(n), node: n }))];
    if (links.length > (self ? 1 : 0)) chain('swift-value', links, path?.module, place, self ? 1 : 0);
  };

  walkFields<Around>(root, { place: SWIFT_TOP, head: SWIFT_TOP, binding: false }, (node, around, field, parent) => {
    count();
    const kind = node.type;
    if (kind === 'ERROR' || swiftDeadBranch(node)) return false;
    if (parent !== undefined && ((field === 'condition' && CONDITIONAL.has(parent.type)) || inDeadCases(node, parent))) return false;
    if (kind === 'import_declaration') {
      found(swiftImportUse(node), SWIFT_TOP, 'import');
      return false;
    }

    let { place, binding } = around;
    // The extended type and the list after a colon are written outside what they open.
    const outer = node.id === around.extended || kind === 'inheritance_clause';
    if (outer) place = around.head;
    // The whole pattern of a declaration, of `if let` or of `for` names what it binds.
    if ((field === 'pattern' && (parent?.type === 'pattern_binding' || parent?.type === 'optional_binding_condition')) || (field === null && parent?.type === 'for_statement' && kind.endsWith('pattern'))) binding = true;

    if (kind === 'attribute') {
      const name = node.childForFieldName('name');
      const last = name === null ? undefined : swiftTypePath(name)?.names.at(-1)?.name;
      // An attribute that starts with a small letter is the language's own, with its arguments.
      if (name === null || last === undefined || !CAPITALISED.test(last)) return false;
      // What stands before a declaration of a type is written outside it.
      if (parent && (SWIFT_TYPE_KINDS.has(parent.type) || parent.type === 'extension_declaration')) place = around.head;
      type(name, 'swift-attribute', place);
      read.add(name.id);
      found(swiftEnvironmentUse(node), place);
    } else if (kind === 'type_identifier' || kind === 'qualified_type') {
      if (!read.has(node.id)) {
        const extended = node.id === around.extended;
        type(node, extended ? 'swift-extended' : 'swift-type', place, parent?.type === 'inheritance_clause' ? 'extends' : undefined);
      }
    } else if (kind === 'macro_expansion') {
      found(swiftMacroUse(node), place, 'call');
    } else if (kind === 'call_expression') {
      found(swiftEnvironmentUse(node), place);
    } else if (kind === 'member_expression') {
      if (!read.has(node.id)) expression(node, place, parent?.type === 'call_expression' && field === 'function');
    } else if (kind === 'module_qualified_name') {
      if (!read.has(node.id)) expression(node, place, parent?.type === 'call_expression' && field === 'function');
    } else if (kind === 'identifier') {
      const naming = (field !== null && NAMING_FIELDS.has(field)) || (field === 'pattern' && parent?.type !== 'case_pattern_element' && parent?.type !== 'case_item' && parent?.type !== 'tuple_pattern_element')
        || (parent !== undefined && NAMING_PARENTS.has(parent.type)) || (parent?.type === 'capture_item' && parent.namedChild(0)?.id === node.id) || (parent?.type === 'for_statement' && field === null);
      if (!naming && !binding && !read.has(node.id)) expression(node, place, parent?.type === 'call_expression' && field === 'function');
    } else if (kind === 'key_path_expression') {
      const start = node.namedChild(0);
      if (start && start.type !== 'key_path_component') {
        const further: Node[] = [];
        for (const component of node.namedChildren.slice(1)) {
          const name = component?.type === 'key_path_component' ? component.namedChild(0) : null;
          if (name?.type !== 'identifier') break;
          further.push(name);
        }
        if (start.type === 'type_identifier' || start.type === 'qualified_type') rooted(start, further, place);
      }
    } else if (kind === 'enum_case_pattern') {
      const start = node.namedChildren.find((child) => child?.type === 'type_identifier' || child?.type === 'qualified_type');
      const name = node.childForFieldName('name');
      if (start) rooted(start, name ? [name] : [], place);
    } else if (kind === 'value_binding_pattern') {
      binding = true;
    }

    const opens = SWIFT_TYPE_KINDS.has(kind) || kind === 'extension_declaration';
    const entered = swiftEnter(place, node, lineOf) ?? place;
    const extended = kind === 'extension_declaration' ? node.childForFieldName('type')?.id : around.extended;
    return { place: entered, binding, extended, head: opens ? place : around.head };
  });
  return out;
}
