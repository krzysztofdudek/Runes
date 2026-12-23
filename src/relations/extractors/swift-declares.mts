/**
 * The record of one Swift file: what it declares, extends and imports, and which names an error may hide (docs/languages/swift.md, "What declares a name" and "Damaged files"). It reads the tree alone.
 *
 * WHAT IS RECORDED. Every type, alias and associated type, under the key of its place; every extension, with its members and the types in it; functions, variables and macros of the file; methods, properties and `enum` cases as members. A type declared in code is recorded under the line it starts on. Nothing is taken from under an `ERROR` node or from a branch of `#if false`.
 *
 * ACCESS is the one that holds: what the declaration writes, else what its extension writes, its protocol or, for a case, its `enum` has, else `internal`.
 *
 * DAMAGE. What the file declares at its top after the first error is only possible, with everything inside it: after an error a member of a type can read as a declaration of the file. So is what a type or an extension with an error declares after that error. It is not declared, and its name goes to the `unseen` of the file. A type or an extension with an error holds every name of its text in its own `unseen`. That text is scanned once for each damaged type around it, so the types inside damaged types share a budget of a few times the file, and a type past it is not recorded.
 *
 * The parser tells of a brace or a quote too few or too many only where they stop fitting, long after the place. After a `}` too few the next declarations of the file read as parts of the one before, and after a `"""` too few as the text of a string, so in a damaged file each name that follows a declaring keyword anywhere in the text is `unseen`. After a `}` too many the rest of a type reads as declarations of the file, up to a `}` that closes nothing, so where there is one only what stands ahead of the end of the first body is certain.
 */
import type { Node } from 'web-tree-sitter';
import { walk } from '../../ast/walk.mjs';
import { walkScoped } from './scope-walk.mjs';
import type { LineOf } from './lines.mjs';
import type { SwiftAccess, SwiftDeclaration, SwiftExtension, SwiftFileFacts, SwiftImport, SwiftKind, SwiftMember, SwiftMemberKind } from './swift-facts.mjs';
import { swiftKey } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftAccess, swiftDeadBranch, swiftDeclaredAt, swiftEnter, swiftExtendedName, swiftImport, swiftName, swiftSupers, swiftTypeParameters, swiftTypesNamed, type SwiftPlace } from './swift-syntax.mjs';

/** Called for each node visited, and with the length of each text scanned for names: what the work is counted in. */
export type SwiftCount = (steps?: number) => void;

/** How many times over the text of the file is scanned for the names of damaged types, one inside another. */
const DAMAGED_TEXT_BUDGET = 4;

const NAMES = /`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*/gu;
const DECLARED_IN_TEXT = /(?<![\p{L}\p{N}_])(?:struct|class|enum|actor|protocol|typealias|associatedtype|macro|func|let|var)\s+(`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*)/gu;

const bare = (name: string): string => (name.length > 2 && name.startsWith('`') ? name.slice(1, -1) : name);

const DECLARED_KINDS: ReadonlyMap<string, SwiftKind> = new Map<string, SwiftKind>([...SWIFT_TYPE_KINDS, ['typealias_declaration', 'typealias'], ['associatedtype_declaration', 'associatedtype'], ['macro_declaration', 'macro']]);

/** What holds the declarations directly in a body: the file, or the members of a type or an extension. */
interface Sink {
  /** Undefined for the file: its functions and variables are declarations. */
  members?: { list: SwiftMember[]; seen: Set<string> };
  unseen: Set<string>;
  /** The access a declaration takes where it writes none: that of the extension or the protocol. */
  inherited?: SwiftAccess;
  /** The access of the cases, in an `enum`. */
  cases?: SwiftAccess;
  /** The body has an error: what it declares after the first error of the file may belong elsewhere. */
  damaged: boolean;
}

interface Scope {
  place: SwiftPlace;
  /** Undefined inside code and in the head of a declaration. */
  sink?: Sink | undefined;
}

/** The end of the first declaration or statement of the file that has a body, below the containers of declarations. */
function firstBodyEnd(root: Node, lineOf: LineOf, count: SwiftCount): number {
  let end = Infinity;
  walk(root, (node) => {
    count();
    if (end !== Infinity) return false;
    if (node.id === root.id || swiftEnter(SWIFT_TOP, node, lineOf) === undefined) return true;
    if (node.text.includes('{')) end = node.endIndex;
    return false;
  });
  return end;
}

/** Where what a damaged file declares stops being certain. */
function certainUntil(root: Node, lineOf: LineOf, count: SwiftCount): number {
  let from = Infinity;
  let open = 0;
  let stray = false;
  walkScoped<'top' | 'inside'>(root, 'top', (node, at) => {
    count();
    if (node.type !== 'ERROR' && !node.isMissing) return node.hasError && (at === 'top' && swiftEnter(SWIFT_TOP, node, lineOf) === undefined ? 'top' : 'inside');
    from = Math.min(from, node.startIndex);
    if (at === 'top') {
      for (const child of node.children) {
        if (child?.type === '{') open++;
        else if (child?.type === '}' && --open < 0) stray = true;
      }
    }
    return false;
  });
  return stray ? Math.min(from, firstBodyEnd(root, lineOf, count)) : from;
}

/** The names a pattern of `let` or `var` binds, in the order written. */
function patternNames(pattern: Node, count: SwiftCount): Node[] {
  const out: Node[] = [];
  const queue: Node[] = [pattern];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]!;
    count();
    if (node.type === 'identifier') out.push(node);
    else for (const child of node.namedChildren) if (child !== null) queue.push(child.childForFieldName('pattern') ?? child);
  }
  return out;
}

/** The names a declaration declares, none where the name is missing; undefined for any other node. */
function declaredNames(node: Node, count: SwiftCount): { names: string[]; kind: SwiftMemberKind } | undefined {
  const names: string[] = [];
  const add = (name: Node | null | undefined): void => {
    if (name && name.text !== '') names.push(swiftName(name));
  };
  if (node.type === 'function_declaration' || DECLARED_KINDS.has(node.type)) {
    add(node.childForFieldName('name'));
    return { names, kind: 'func' };
  }
  if (node.type === 'constant_declaration' || node.type === 'variable_declaration') {
    for (const binding of node.namedChildren) {
      const pattern = binding?.type === 'pattern_binding' ? binding.childForFieldName('pattern') : null;
      if (pattern) for (const name of patternNames(pattern, count)) add(name);
    }
    return { names, kind: 'value' };
  }
  if (node.type !== 'enum_case_declaration') return undefined;
  for (const item of node.namedChildren) if (item?.type === 'enum_case') add(item.childForFieldName('name'));
  return { names, kind: 'case' };
}

/** Where the name a declaration declares is written: of its first name when it declares several. */
function nameStart(node: Node): number {
  const own = node.childForFieldName('name');
  if (own) return own.startIndex;
  const first = node.namedChildren.find((child) => child?.type === 'pattern_binding' || child?.type === 'enum_case');
  return (first ?? node).startIndex;
}

export function swiftFileFacts(root: Node, lineOf: LineOf, count: SwiftCount = () => {}): SwiftFileFacts {
  const imports: SwiftImport[] = [];
  const declarations: SwiftDeclaration[] = [];
  const extensions: SwiftExtension[] = [];
  const lists: { from: Set<string>; to: string[] }[] = [];
  const file: Sink = { unseen: new Set(), damaged: root.hasError };
  const certain = root.hasError ? certainUntil(root, lineOf, count) : Infinity;
  const values = new Set<string>();
  let budget = DAMAGED_TEXT_BUDGET * root.endIndex;

  const namesOf = (node: Node): string[] => {
    const text = node.text;
    count(text.length);
    return [...new Set((text.match(NAMES) ?? []).map(bare))];
  };
  /** What a text may declare, whatever the tree says of it. */
  const declaredIn = (text: string): void => {
    count(text.length);
    for (const match of text.matchAll(DECLARED_IN_TEXT)) file.unseen.add(bare(match[1]!));
  };
  if (root.hasError) declaredIn(root.text);

  /** An `unseen` of a record, filled in as the names are met and written out at the end. */
  const unseenList = (from: Set<string>): string[] => {
    const to: string[] = [];
    lists.push({ from, to });
    return to;
  };

  /** The declaration of a type, an alias, an associated type or a macro, and the scope of what is in it. */
  const declare = (node: Node, kind: SwiftKind, name: string, { place, sink }: Scope): Scope | false => {
    const isType = SWIFT_TYPE_KINDS.has(node.type);
    const access = swiftAccess(node) ?? sink?.inherited ?? 'internal';
    const body: Sink = { unseen: new Set(), members: { list: [], seen: new Set() }, damaged: node.hasError };
    if (isType && node.hasError) {
      budget -= node.endIndex - node.startIndex;
      if (budget < 0) return false;
      for (const found of namesOf(node)) body.unseen.add(found);
    }
    if (kind === 'protocol') body.inherited = access;
    if (kind === 'enum') body.cases = access;
    declarations.push({
      key: swiftKey(swiftDeclaredAt(place, node, name, lineOf)),
      kind,
      access,
      alias: kind === 'typealias' ? aliasOf(node) : [],
      supers: isType || kind === 'associatedtype' ? swiftSupers(node) : [],
      params: kind === 'protocol' ? [] : swiftTypeParameters(node),
      members: body.members!.list,
      unseen: unseenList(body.unseen),
    });
    const inner = swiftEnter(place, node, lineOf) ?? place;
    return isType ? { place: inner, sink: body } : { place: inner };
  };

  const extend = (node: Node, scope: Scope): Scope | false => {
    const name = swiftExtendedName(node);
    if (name === undefined) {
      declaredIn(node.text);
      return false;
    }
    const body: Sink = { unseen: new Set(), members: { list: [], seen: new Set() }, damaged: node.hasError };
    const access = swiftAccess(node);
    if (access !== undefined) body.inherited = access;
    if (node.hasError) for (const found of namesOf(node)) body.unseen.add(found);
    extensions.push({ name, supers: swiftSupers(node), members: body.members!.list, unseen: unseenList(body.unseen) });
    return { place: swiftEnter(scope.place, node, lineOf)!, sink: body };
  };

  /** A function, a variable or a case that stands directly in a body. */
  const add = (node: Node, found: { names: string[]; kind: SwiftMemberKind }, sink: Sink): void => {
    const own = swiftAccess(node);
    const access = found.kind === 'case' ? sink.cases ?? 'internal' : own ?? sink.inherited ?? 'internal';
    for (const name of found.names) {
      const seen = `${name}\0${found.kind}\0${access}`;
      if (sink.members) {
        if (!sink.members.seen.has(seen)) sink.members.list.push({ name, kind: found.kind, access });
        sink.members.seen.add(seen);
      } else if (!values.has(seen)) {
        values.add(seen);
        declarations.push({ key: swiftKey([name]), kind: found.kind === 'func' ? 'func' : 'value', access, alias: [], supers: [], params: [], members: [], unseen: [] });
      }
    }
  };

  walkScoped<Scope>(root, { place: SWIFT_TOP, sink: file }, (node, scope) => {
    count();
    if (node.type === 'ERROR' || swiftDeadBranch(node)) return false;
    if (node.type === 'import_declaration') {
      const found = swiftImport(node);
      if (found) imports.push(found);
      return false;
    }
    if (node.type === 'extension_declaration') return extend(node, scope);
    const { place, sink } = scope;
    const kind = DECLARED_KINDS.get(node.type);
    const found = kind === undefined && sink === undefined ? undefined : declaredNames(node, count);
    if (found !== undefined) {
      if (sink?.damaged && certain <= nameStart(node)) {
        for (const name of found.names) file.unseen.add(name);
        return false;
      }
      if (kind !== undefined) return found.names.length === 0 ? false : declare(node, kind, found.names[0]!, scope);
      add(node, found, sink!);
    }
    const next = swiftEnter(place, node, lineOf);
    return next && { place: next };
  });

  for (const { from, to } of lists) for (const name of from) to.push(name);
  return { damaged: root.hasError, unseen: [...file.unseen], imports, declarations, extensions };
}

/** What a `typealias` stands for, by written names. */
function aliasOf(node: Node): string[] {
  const type = node.childForFieldName('type');
  return type === null ? [] : swiftTypesNamed(type);
}
