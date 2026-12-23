/**
 * The record of one Swift file: what it declares, extends and imports, and which names an error may hide (docs/languages/swift.md, "What declares a name" and "Damaged files"). It reads the tree alone.
 *
 * WHAT IS RECORDED. Every type, alias and associated type, under the key of its place; every extension, with its members and the types in it; functions, variables and macros of the file; methods, properties and `enum` cases as members. A type declared in code is recorded under the line it starts on. Nothing is taken from under an `ERROR` node or from a branch of `#if false`.
 *
 * ACCESS is the one that holds: what the declaration writes, else what its extension writes, its protocol or, for a case, its `enum` has, else `internal`.
 *
 * DAMAGE. What the file declares at its top after the first error is only possible, with everything inside it: after an error a member of a type can read as a declaration of the file. So is a declaration with an error before its name. Those names go to `unseen` and are not declared. A type or an extension with an error holds every name of its text in its own `unseen`. That text is scanned once for each damaged type around it, so the types inside damaged types share a budget of a few times the file; a type past it is not recorded and its name stays unseen.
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

/** How many times over the text of the file is scanned for the names of damaged types inside other types. */
const NESTED_TEXT_BUDGET = 4;

const NAMES = /`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*/gu;
const NAMED_IN_ERROR = /(?<![\p{L}\p{N}_])(?:struct|class|enum|actor|protocol|typealias)\s+(`[^`\n]+`|[\p{L}_][\p{L}\p{M}\p{N}_]*)/gu;

const bare = (name: string): string => (name.length > 2 && name.startsWith('`') ? name.slice(1, -1) : name);

/** What holds the declarations directly in a body: the file, or the members of a type or an extension. */
interface Sink {
  /** Undefined for the file: its functions and variables are declarations. */
  members?: { list: SwiftMember[]; seen: Set<string> };
  unseen: Set<string>;
  /** The access a declaration takes where it writes none: that of the extension or the protocol. */
  inherited?: SwiftAccess;
  /** The access of the cases, in an `enum`. */
  cases?: SwiftAccess;
}

interface Scope {
  place: SwiftPlace;
  /** Undefined inside code and in the head of a declaration. */
  sink?: Sink | undefined;
  /** Below a declaration that is only possible: names go to `unseen` of the file and nothing is declared. */
  possible: boolean;
}

interface Damage { from: number; named: string[] }

/** Where the first error or missing token starts, and the names that follow a keyword of a type in the text of an error. */
function damageOf(root: Node, count: SwiftCount): Damage {
  const out: Damage = { from: Infinity, named: [] };
  walk(root, (node) => {
    count();
    if (node.type !== 'ERROR' && !node.isMissing) return node.hasError;
    out.from = Math.min(out.from, node.startIndex);
    if (node.type !== 'ERROR') return false;
    const text = node.text;
    count(text.length);
    for (const match of text.matchAll(NAMED_IN_ERROR)) out.named.push(bare(match[1]!));
    return false;
  });
  return out;
}

/** The names a pattern of `let` or `var` binds, in the order written. */
function patternNames(pattern: Node, count: SwiftCount): string[] {
  const out: string[] = [];
  const queue: Node[] = [pattern];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]!;
    count();
    if (node.type === 'identifier') out.push(swiftName(node));
    else for (const child of node.namedChildren) if (child !== null && child.type !== 'type_annotation') queue.push(child.childForFieldName('pattern') ?? child);
  }
  return out;
}

/** The names a declaration of functions or variables declares, or of the cases of an `enum`. */
function declaredNames(node: Node, count: SwiftCount): { names: string[]; kind: SwiftMemberKind } | undefined {
  if (node.type === 'function_declaration') {
    const name = node.childForFieldName('name');
    return { names: name === null || name.text === '' ? [] : [swiftName(name)], kind: 'func' };
  }
  if (node.type === 'constant_declaration' || node.type === 'variable_declaration') {
    const names: string[] = [];
    for (const binding of node.namedChildren) {
      const pattern = binding?.type === 'pattern_binding' ? binding.childForFieldName('pattern') : null;
      if (pattern) names.push(...patternNames(pattern, count));
    }
    return { names: names.filter((n) => n !== ''), kind: 'value' };
  }
  if (node.type !== 'enum_case_declaration') return undefined;
  const names: string[] = [];
  for (const item of node.namedChildren) {
    const name = item?.type === 'enum_case' ? item.childForFieldName('name') : null;
    if (name && name.text !== '') names.push(swiftName(name));
  }
  return { names, kind: 'case' };
}

/** Where the name a declaration declares is written: of its first name when it declares several. */
function nameStart(node: Node): number {
  const own = node.childForFieldName('name');
  if (own) return own.startIndex;
  const first = node.namedChildren.find((child) => child?.type === 'pattern_binding' || child?.type === 'enum_case');
  return (first ?? node).startIndex;
}

/** An error before the name: the declaration may be of another kind or place than it reads. */
const brokenHead = (node: Node, name: number): boolean => node.hasError && node.children.some((child) => child !== null && (child.type === 'ERROR' || child.isMissing) && child.startIndex < name);

const DECLARED_KINDS: ReadonlyMap<string, SwiftKind> = new Map<string, SwiftKind>([...SWIFT_TYPE_KINDS, ['typealias_declaration', 'typealias'], ['associatedtype_declaration', 'associatedtype'], ['macro_declaration', 'macro']]);

export function swiftFileFacts(root: Node, lineOf: LineOf, count: SwiftCount = () => {}): SwiftFileFacts {
  const imports: SwiftImport[] = [];
  const declarations: SwiftDeclaration[] = [];
  const extensions: SwiftExtension[] = [];
  const lists: { from: Set<string>; to: string[] }[] = [];
  const file: Sink = { unseen: new Set() };
  const damage: Damage = root.hasError ? damageOf(root, count) : { from: Infinity, named: [] };
  for (const name of damage.named) file.unseen.add(name);
  const values = new Set<string>();
  let budget = NESTED_TEXT_BUDGET * root.endIndex;

  const namesOf = (node: Node): string[] => {
    const text = node.text;
    count(text.length);
    return [...new Set((text.match(NAMES) ?? []).map(bare))];
  };
  /** An `unseen` of a record, filled in as the names are met and written out at the end. */
  const unseenList = (from: Set<string>): string[] => {
    const to: string[] = [];
    lists.push({ from, to });
    return to;
  };

  /** The declaration of a type, an alias, an associated type or a macro, and the scope of what is in it. */
  const declare = (node: Node, kind: SwiftKind, scope: Scope): Scope | false | undefined => {
    const nameNode = node.childForFieldName('name');
    if (nameNode === null || nameNode.text === '') return false;
    const name = swiftName(nameNode);
    const isType = SWIFT_TYPE_KINDS.has(node.type);
    const inner = swiftEnter(scope.place, node, lineOf) ?? scope.place;
    if (scope.possible || scope.place.lost) {
      file.unseen.add(name);
      return { place: inner, possible: true };
    }
    const sink = scope.sink;
    const access = swiftAccess(node) ?? sink?.inherited ?? 'internal';
    const body: Sink = { unseen: new Set(), members: { list: [], seen: new Set() } };
    if (isType && node.hasError) {
      const nested = scope.place.key.length > 0;
      const length = node.endIndex - node.startIndex;
      if (nested && length > budget) {
        (sink ?? file).unseen.add(name);
        return false;
      }
      if (nested) budget -= length;
      for (const found of namesOf(node)) body.unseen.add(found);
    }
    if (kind === 'protocol') body.inherited = access;
    if (kind === 'enum') body.cases = access;
    declarations.push({
      key: swiftKey(swiftDeclaredAt(scope.place, node, name, lineOf)),
      kind,
      access,
      alias: kind === 'typealias' ? aliasOf(node) : [],
      supers: isType || kind === 'associatedtype' ? swiftSupers(node) : [],
      params: kind === 'protocol' ? [] : swiftTypeParameters(node),
      members: body.members!.list,
      unseen: unseenList(body.unseen),
    });
    return isType ? { place: inner, sink: body, possible: false } : { place: inner, possible: false };
  };

  const extend = (node: Node, scope: Scope): Scope => {
    const name = swiftExtendedName(node);
    const inner = swiftEnter(scope.place, node, lineOf)!;
    if (name === undefined || scope.possible) return { place: inner, possible: true };
    const body: Sink = { unseen: new Set(), members: { list: [], seen: new Set() } };
    const access = swiftAccess(node);
    if (access !== undefined) body.inherited = access;
    if (node.hasError) for (const found of namesOf(node)) body.unseen.add(found);
    extensions.push({ name, supers: swiftSupers(node), members: body.members!.list, unseen: unseenList(body.unseen) });
    return { place: inner, sink: body, possible: false };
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
      } else if (found.kind !== 'case' && !values.has(seen)) {
        values.add(seen);
        declarations.push({ key: swiftKey([name]), kind: found.kind === 'func' ? 'func' : 'value', access, alias: [], supers: [], params: [], members: [], unseen: [] });
      }
    }
  };

  walkScoped<Scope>(root, { place: SWIFT_TOP, sink: file, possible: false }, (node, scope) => {
    count();
    if (node.type === 'ERROR' || swiftDeadBranch(node)) return false;
    if (node.type === 'import_declaration') {
      const found = scope.sink === file ? swiftImport(node) : undefined;
      if (found) imports.push(found);
      return false;
    }
    if (node.type === 'extension_declaration') return extend(node, scope);
    const kind = DECLARED_KINDS.get(node.type);
    const sink = scope.sink;
    const declaring = kind !== undefined || node.type === 'function_declaration' || node.type === 'constant_declaration' || node.type === 'variable_declaration' || node.type === 'enum_case_declaration';
    let here = scope;
    if (declaring && !scope.possible) {
      const name = nameStart(node);
      const broken = brokenHead(node, name);
      if (broken || (sink === file && damage.from <= name)) {
        here = { ...scope, possible: true };
        if (node.startIndex < damage.from || broken) for (const found of namesOf(node)) (sink ?? file).unseen.add(found);
      }
    }
    if (kind !== undefined) return declare(node, kind, here);
    const found = sink === undefined && !here.possible ? undefined : declaredNames(node, count);
    if (found !== undefined) {
      if (here.possible) for (const name of found.names) file.unseen.add(name);
      else add(node, found, sink!);
    }
    const next = swiftEnter(scope.place, node, lineOf);
    if (next === undefined) return here === scope ? undefined : here;
    return { place: next, possible: here.possible };
  });

  for (const { from, to } of lists) for (const name of from) to.push(name);
  return { damaged: root.hasError, unseen: [...file.unseen], imports, declarations, extensions };
}

/** What a `typealias` stands for, by written names. */
function aliasOf(node: Node): string[] {
  const type = node.childForFieldName('type');
  return type === null ? [] : swiftTypesNamed(type);
}
