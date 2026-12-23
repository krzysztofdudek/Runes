/**
 * What a node of a Swift tree writes: names without backticks, type names by segments, module selectors, attributes, access, imports, and the key of the place a node stands in. The reader of declarations and the reader of uses share it, so that both write a name and a place in one way (swift-facts.mts holds the text of both).
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
import { swiftExtensionSegment, swiftKey, swiftWritten } from './swift-facts.mjs';
import type { SwiftAccess, SwiftImport, SwiftImportKind, SwiftSegment, SwiftWritten } from './swift-facts.mjs';

/** One segment of a written type, with the node that writes it, so that a use gets its line. */
export interface SwiftNamePart { name: string; node: Node }

/** A type as a file writes it: `M::A.B<C>` is module `M`, segments `A` and `B`. */
export interface SwiftTypePath { module?: string; names: SwiftNamePart[] }

/** Where a node stands. `key` holds the segments around it; `local` is true inside code (a function, a closure, a block), where a type gets a `local <line>` segment; `lost` is true below an extension whose type no name can say, where nothing is recorded. */
export interface SwiftPlace { readonly key: readonly SwiftSegment[]; readonly local: boolean; readonly lost?: true; readonly depth?: number }

export const SWIFT_TOP: SwiftPlace = { key: [], local: false };

/** The nodes that hold declarations without making them local. */
const CONTAINERS: ReadonlySet<string> = new Set(['source_file', 'member_block', 'enum_member_block', 'conditional_compilation_block', 'if_directive', 'elseif_directive', 'else_directive']);

/** The declarations whose body holds members and nested types, by node type. */
export const SWIFT_TYPE_KINDS: ReadonlyMap<string, 'struct' | 'class' | 'enum' | 'actor' | 'protocol'> = new Map([
  ['struct_declaration', 'struct'],
  ['class_declaration', 'class'],
  ['enum_declaration', 'enum'],
  ['actor_declaration', 'actor'],
  ['protocol_declaration', 'protocol'],
]);

export const swiftName = (node: Node): string => {
  const text = node.text;
  return text.length > 1 && text.startsWith('`') && text.endsWith('`') ? text.slice(1, -1) : text;
};

/** How many types stand one inside another before a further one is read as a damaged body, so that no key grows without end. Sources people write stay in single figures. */
const DEEPEST_TYPE = 64;

export const swiftTooDeep = (place: SwiftPlace, node: Node): boolean => SWIFT_TYPE_KINDS.has(node.type) && (place.depth ?? 0) >= DEEPEST_TYPE;

/** The segments of the place a declaration called `name` has, `node` being the declaration. */
export function swiftDeclaredAt(place: SwiftPlace, node: Node, name: string, lineOf: LineOf): SwiftSegment[] {
  return place.local ? [...place.key, { local: lineOf(node) }, name] : [...place.key, name];
}

/**
 * The place the children of `node` stand in, when it differs from the place of `node`: inside a type the type, inside an extension the extension, inside anything that is not a container of declarations code. Both the record and `within` of a use are `swiftKey(place.key)`.
 */
export function swiftEnter(place: SwiftPlace, node: Node, lineOf: LineOf): SwiftPlace | undefined {
  if (SWIFT_TYPE_KINDS.has(node.type)) {
    if (swiftTooDeep(place, node)) return { ...place, local: false, lost: true };
    const name = node.childForFieldName('name');
    if (name === null || name.text === '') return { ...place, local: true, lost: true };
    return { key: swiftDeclaredAt(place, node, swiftName(name), lineOf), local: false, depth: (place.depth ?? 0) + 1, ...(place.lost && { lost: true }) };
  }
  if (node.type === 'extension_declaration') {
    const written = swiftExtendedName(node);
    return written === undefined ? { key: place.key, local: false, lost: true } : { key: [swiftExtensionSegment({ name: written, selfTypes: swiftSelfTypes(node) })], local: false, depth: 1 };
  }
  if (CONTAINERS.has(node.type) || place.local) return undefined;
  return { ...place, local: true };
}

export const swiftWithin = (place: SwiftPlace): SwiftWritten => swiftKey(place.key);

/** A branch of `#if false` (or `#elseif false`): the compiler reads none of it. */
export function swiftDeadBranch(node: Node): boolean {
  if (node.type !== 'if_directive' && node.type !== 'elseif_directive') return false;
  const condition = node.childForFieldName('condition');
  return condition !== null && condition.type === 'boolean_literal' && condition.text === 'false';
}

/** The children of a node that are of `type`. */
function parts(node: Node, type: string): Node[] {
  return node.namedChildren.filter((child): child is Node => child !== null && child.type === type);
}

/** The names of the attributes of a declaration, without `@` (`testable`, `_exported`). */
export function swiftAttributes(node: Node): string[] {
  const out: string[] = [];
  for (const attribute of parts(node, 'attribute')) {
    const name = attribute.childForFieldName('name');
    if (name !== null) out.push(name.text);
  }
  return out;
}

const ACCESS: Readonly<Record<string, SwiftAccess>> = { public: 'public', open: 'public', package: 'package', internal: 'internal', private: 'private', fileprivate: 'private' };

/** The access a declaration writes for itself, undefined when it writes none. `private(set)` says only who writes, so it is no access here. */
export function swiftAccess(node: Node): SwiftAccess | undefined {
  for (const modifier of parts(node, 'declaration_modifier')) {
    const found = ACCESS[modifier.text];
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Whether a member is one of the type itself: `static`, or `class`, which a subclass may override. */
export function swiftStatic(node: Node): boolean {
  return parts(node, 'declaration_modifier').some((modifier) => modifier.text === 'static' || modifier.text === 'class');
}

const SUGAR: Readonly<Record<string, string>> = { array_type: 'Array', inline_array_type: 'InlineArray', dictionary_type: 'Dictionary', optional_type: 'Optional', implicitly_unwrapped_type: 'Optional' };

/** One `type_identifier`: its name and, when written, the module before `::`. */
function identifierPart(node: Node): { module?: string; part: SwiftNamePart } | undefined {
  const name = node.childForFieldName('name');
  if (name === null || name.text === '') return undefined;
  const selector = parts(node, 'module_selector')[0]?.childForFieldName('name');
  const part = { name: swiftName(name), node: name };
  return selector ? { module: swiftName(selector), part } : { part };
}

/** `(A)` is `A`: a type in brackets by itself is no tuple. */
function withoutBrackets(type: Node | null): Node | null {
  let node = type;
  while (node?.type === 'tuple_type' && node.namedChildCount === 1) {
    const inner = node.namedChild(0)!.childForFieldName('type');
    if (inner === null) break;
    node = inner;
  }
  return node;
}

/** A type that names one thing by segments: `A`, `M::A.B`, `A<C>.B`, `(A).B`; `[C].B` is `Swift.Array.B`. Undefined for any other type. */
export function swiftTypePath(type: Node): SwiftTypePath | undefined {
  const members: SwiftNamePart[] = [];
  let node = withoutBrackets(type);
  while (node !== null && node.type === 'qualified_type') {
    const member = node.childForFieldName('member');
    const read = member === null ? undefined : identifierPart(member);
    if (read === undefined) return undefined;
    members.push(read.part);
    node = withoutBrackets(node.childForFieldName('base'));
  }
  if (node === null) return undefined;
  members.reverse();
  const sugar = SUGAR[node.type];
  if (sugar !== undefined) return { names: [{ name: 'Swift', node }, { name: sugar, node }, ...members] };
  if (node.type !== 'type_identifier') return undefined;
  const first = identifierPart(node);
  if (first === undefined) return undefined;
  const names = [first.part, ...members];
  return first.module === undefined ? { names } : { module: first.module, names };
}

const writtenPath = (path: SwiftTypePath): SwiftWritten => swiftWritten(path.names.map((p) => p.name), path.module);

const WRAPPERS: ReadonlySet<string> = new Set(['composition_type', 'attributed_type', 'existential_type', 'opaque_type']);

/** The written names a type stands for: each part of `A & B`, what `any`, `some` and attributes wrap; none for a tuple, a function, a metatype or a suppressed `~P`. */
export function swiftTypesNamed(type: Node): SwiftWritten[] {
  const out: SwiftWritten[] = [];
  const queue: Node[] = [type];
  for (let i = 0; i < queue.length; i++) {
    const node = withoutBrackets(queue[i]!)!;
    if (WRAPPERS.has(node.type)) {
      for (const child of node.namedChildren) if (child !== null) queue.push(child);
      continue;
    }
    const path = swiftTypePath(node);
    if (path !== undefined) out.push(writtenPath(path));
  }
  return out;
}

/** The written name of the type an `extension` extends, undefined when it names no one type. */
export function swiftExtendedName(node: Node): SwiftWritten | undefined {
  const type = node.childForFieldName('type');
  if (type === null) return undefined;
  const path = swiftTypePath(type);
  return path === undefined ? undefined : writtenPath(path);
}

/** What `where Self: Q` says `Self` must be. `Self == S` is none: the compiler looks no name up in `S` for it. */
export function swiftSelfTypes(node: Node): SwiftWritten[] {
  const out: SwiftWritten[] = [];
  for (const clause of parts(node, 'generic_where_clause')) {
    for (const requirement of parts(clause, 'generic_requirement')) {
      const right = requirement.childForFieldName('right');
      if (requirement.childForFieldName('left')?.text === 'Self' && right && requirement.children.some((c) => c?.type === ':')) out.push(...swiftTypesNamed(right));
    }
  }
  return out;
}

/** What a type declaration or an extension inherits from: the list after the colon, and in a protocol `where Self: P`. */
export function swiftSupers(node: Node): SwiftWritten[] {
  const out: SwiftWritten[] = [];
  for (const clause of parts(node, 'inheritance_clause')) {
    for (const type of clause.namedChildren) if (type !== null) out.push(...swiftTypesNamed(type));
  }
  return node.type === 'protocol_declaration' ? [...out, ...swiftSelfTypes(node)] : out;
}

/** The type parameters a declaration writes. */
export function swiftTypeParameters(node: Node): string[] {
  const out: string[] = [];
  for (const clause of parts(node, 'generic_parameter_clause')) {
    for (const parameter of parts(clause, 'generic_parameter')) {
      const name = parameter.childForFieldName('name');
      if (name !== null && name.text !== '') out.push(swiftName(name));
    }
  }
  return out;
}

const IMPORT_KINDS: ReadonlySet<string> = new Set(['struct', 'class', 'enum', 'protocol', 'typealias', 'func', 'let', 'var']);

/** An `import`: its path, the kind it asks for, and its attributes. */
export function swiftImport(node: Node): SwiftImport | undefined {
  const path = node.childForFieldName('path');
  if (path === null) return undefined;
  let module: string | undefined;
  const names: string[] = [];
  for (const child of path.namedChildren) {
    if (child === null) continue;
    if (child.type === 'module_selector') module = swiftName(child.childForFieldName('name') ?? child);
    else names.push(swiftName(child));
  }
  if (names.length === 0 || names.some((n) => n === '')) return undefined;
  const out: SwiftImport = { path: swiftWritten(names, module), attributes: swiftAttributes(node) };
  const kind = node.children.find((c) => c !== null && !c.isNamed && IMPORT_KINDS.has(c.type));
  if (kind) out.kind = kind.type as SwiftImportKind;
  return out;
}
