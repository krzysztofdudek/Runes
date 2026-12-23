/**
 * The record of one Swift file: what it declares, extends and imports, and which names an error may hide (docs/languages/swift.md, "What declares a name" and "Damaged files"). It reads the tree alone.
 *
 * WHAT IS RECORDED. Every type, alias and associated type, under the key of its place; every extension, with its members and the types in it; functions, variables and macros of the file; methods, properties and `enum` cases as members. A type declared in code is recorded under the line it starts on. Nothing is taken from under an `ERROR` node or from a branch of `#if false`.
 *
 * ACCESS is the one that holds: what the declaration writes, else what its extension writes, its protocol or, for a case, its `enum` has, else `internal`.
 *
 * DAMAGE. What the file declares at its top after the first error is only possible, with everything inside it: after an error a member of a type can read as a declaration of the file. It is not declared, and its name goes to the `unseen` of the file. A type or an extension with an error holds every name of its text in its own `unseen`. That text is scanned once for each damaged type around it, so the types inside damaged types share a budget of a few times the file, and a type past it is not recorded.
 *
 * A type nested too deep (`swiftTooDeep`) is not read, and the file counts as damaged.
 *
 * The parser tells of a brace or a quote too few or too many only where they stop fitting, long after the place. After a `}` too few the next declarations read as parts of the one before, and after a `"""` too few as the text of a string, so in a damaged file each name that follows a declaring keyword anywhere in the text is `unseen`. After a `}` too many the rest of a type reads as declarations of the file, up to a `}` that closes nothing. So where the braces of a damaged body do not fit, or a `}` at the top closes nothing, only what stands ahead of the end of the first body in it is certain.
 */
import type { Node } from 'web-tree-sitter';
import { walk } from '../../ast/walk.mjs';
import { walkScoped } from './scope-walk.mjs';
import type { LineOf } from './lines.mjs';
import type { SwiftAccess, SwiftDeclaration, SwiftExtension, SwiftFileFacts, SwiftImport, SwiftKind, SwiftMember, SwiftMemberKind } from './swift-facts.mjs';
import { swiftKey } from './swift-facts.mjs';
import { SWIFT_TOP, SWIFT_TYPE_KINDS, swiftAccess, swiftDeadBranch, swiftDeclaredAt, swiftEnter, swiftExtendedName, swiftImport, swiftName, swiftSelfTypes, swiftStatic, swiftSupers, swiftTooDeep, swiftTypeParameters, swiftTypesNamed, type SwiftPlace } from './swift-syntax.mjs';

/** Called for each node visited, and with the length of each text scanned for names: what the work is counted in. */
export type SwiftCount = (steps?: number) => void;

/** How many times over the text of the file is scanned for the names of damaged types, one inside another. */
const DAMAGED_TEXT_BUDGET = 4;

// Any character past ASCII counts as one of a name: Swift allows most of them, emoji among them, and a name too many only keeps a search from an answer.
const NAME = '(?:`[^`\\n]+`|[A-Za-z_\\u{80}-\\u{10ffff}][\\w\\u{80}-\\u{10ffff}]*)';
const NAMES = new RegExp(NAME, 'gu');
const DECLARED_IN_TEXT = new RegExp(`(?<![\\w\\u{80}-\\u{10ffff}])(?:struct|class|enum|actor|protocol|typealias|associatedtype|macro|func|let|var)\\s+(${NAME})`, 'gu');
/** A name with what follows the name of a type, after a word: the word may be a keyword cut short. */
const AFTER_A_WORD = new RegExp(`(?<![\\w@.\\u{80}-\\u{10ffff}])([a-z]+)[ \\t]+(${NAME})(?=[ \\t]*(?:[:<{=]|where\\b))`, 'gu');
/** The whole words a type is written after, not declared. */
const BEFORE_A_USE: ReadonlySet<string> = new Set('any as await borrowing case catch consuming else extension for guard if import in inout is isolated repeat return sending some switch throw throws try where while'.split(' '));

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
  /** Where what the body declares stops being certain: what starts later may belong elsewhere. */
  certain: number;
}

interface Scope {
  place: SwiftPlace;
  /** Undefined inside code and in the head of a declaration. */
  sink?: Sink | undefined;
}

/** The end of the first declaration or statement with a body in a type, an extension or the file. */
function firstBodyEnd(around: Node, braceAfter: (index: number) => number, lineOf: LineOf, count: SwiftCount): number {
  let end = Infinity;
  walk(around, (node) => {
    count();
    if (end !== Infinity || !node.isNamed) return false;
    if (node.id === around.id || swiftEnter(SWIFT_TOP, node, lineOf) === undefined) return true;
    if (braceAfter(node.startIndex) < node.endIndex) end = node.endIndex;
    return false;
  });
  return end;
}

interface Damage {
  /** Where the first error or missing token starts. */
  from: number;
  /** A brace is missing, or an error holds one without its other half. */
  unbalanced: boolean;
  /** A `}` at the top closes nothing. */
  stray: boolean;
}

function damageOf(root: Node, lineOf: LineOf, count: SwiftCount): Damage {
  const out: Damage = { from: Infinity, unbalanced: false, stray: false };
  let openAtTop = 0;
  walkScoped<'top' | 'inside'>(root, 'top', (node, at) => {
    count();
    if (node.type !== 'ERROR' && !node.isMissing) return node.hasError && (at === 'top' && swiftEnter(SWIFT_TOP, node, lineOf) === undefined ? 'top' : 'inside');
    out.from = Math.min(out.from, node.startIndex);
    if (node.type === '}') out.unbalanced = true;
    let open = 0;
    for (const child of node.children) {
      const step = child?.type === '{' ? 1 : child?.type === '}' ? -1 : 0;
      open += step;
      if (at === 'top' && (openAtTop += step) < 0) out.stray = true;
    }
    if (open !== 0) out.unbalanced = true;
    return false;
  });
  return out;
}

/** The text of a node without its comments and the strings closed on their own line: prose, where a word before a name is no keyword cut short. */
function withoutProse(node: Node, count: SwiftCount): string {
  const text = node.text;
  let out = '';
  let from = 0;
  walk(node, (inner) => {
    count();
    const prose = inner.type === 'line_comment' || inner.type === 'block_comment' || (inner.type === 'string_literal' && !inner.hasError && inner.startPosition.row === inner.endPosition.row);
    if (!prose) return true;
    out += text.slice(from, inner.startIndex - node.startIndex);
    from = inner.endIndex - node.startIndex;
    return false;
  });
  return out + text.slice(from);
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
    const damage: Damage = root.hasError ? damageOf(root, lineOf, count) : { from: Infinity, unbalanced: false, stray: false };
  const text = root.hasError ? root.text : '';
  const braceAfter = (index: number): number => {
    const at = text.indexOf('{', index - root.startIndex);
    return at === -1 ? Infinity : at + root.startIndex;
  };
  const untilFirstBody = (node: Node): number => Math.min(damage.from, firstBodyEnd(node, braceAfter, lineOf, count));
  let tooDeep = false;
  const file: Sink = { unseen: new Set(), certain: damage.stray ? untilFirstBody(root) : damage.from };
  /** A `}` too many moves what a type declares into the type around it, and leaves neither with an error. */
  const certainIn = (node: Node): number => (damage.stray || (damage.unbalanced && node.hasError) ? untilFirstBody(node) : Infinity);
  const values = new Set<string>();
  let budget = DAMAGED_TEXT_BUDGET * root.endIndex;

  const namesOf = (node: Node): string[] => {
    const text = node.text;
    count(text.length);
    return [...new Set((text.match(NAMES) ?? []).map(bare))];
  };
  /** What the text of a node may declare, whatever the tree says of it. */
  const declaredIn = (node: Node): void => {
    const text = node.text;
    count(text.length);
    for (const match of text.matchAll(DECLARED_IN_TEXT)) file.unseen.add(bare(match[1]!));
    for (const match of withoutProse(node, count).matchAll(AFTER_A_WORD)) if (!BEFORE_A_USE.has(match[1]!)) file.unseen.add(bare(match[2]!));
  };
  if (root.hasError) declaredIn(root);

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
    const body: Sink = { unseen: new Set(), members: { list: [], seen: new Set() }, certain: certainIn(node) };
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
      declaredIn(node);
      return false;
    }
    const body: Sink = { unseen: new Set(), members: { list: [], seen: new Set() }, certain: certainIn(node) };
    const access = swiftAccess(node);
    if (access !== undefined) body.inherited = access;
    if (node.hasError) for (const found of namesOf(node)) body.unseen.add(found);
    extensions.push({ name, selfTypes: swiftSelfTypes(node), supers: swiftSupers(node), members: body.members!.list, unseen: unseenList(body.unseen) });
    return { place: swiftEnter(scope.place, node, lineOf)!, sink: body };
  };

  /** A function, a variable or a case that stands directly in a body. */
  const add = (node: Node, found: { names: string[]; kind: SwiftMemberKind }, sink: Sink): void => {
    const own = swiftAccess(node);
    const access = found.kind === 'case' ? sink.cases ?? 'internal' : own ?? sink.inherited ?? 'internal';
    const ofType = sink.members !== undefined && found.kind !== 'case' && swiftStatic(node);
    for (const name of found.names) {
      const seen = `${name}\0${found.kind}\0${access}${ofType ? '\0static' : ''}`;
      if (sink.members) {
        if (!sink.members.seen.has(seen)) sink.members.list.push({ name, kind: found.kind, access, ...(ofType && { static: true as const }) });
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
    if (swiftTooDeep(place, node)) {
      declaredIn(node);
      tooDeep = true;
      return false;
    }
    const kind = DECLARED_KINDS.get(node.type);
    const found = kind === undefined && sink === undefined ? undefined : declaredNames(node, count);
    if (found !== undefined) {
      if (sink !== undefined && sink.certain <= nameStart(node)) {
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
  return { damaged: root.hasError || tooDeep, unseen: [...file.unseen], imports, declarations, extensions };
}

/** What a `typealias` stands for, by written names. */
function aliasOf(node: Node): string[] {
  const type = node.childForFieldName('type');
  return type === null ? [] : swiftTypesNamed(type);
}
