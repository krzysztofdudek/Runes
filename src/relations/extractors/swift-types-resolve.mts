/**
 * The types of all records put together: every declaration under the type it belongs to, extensions bound to their types, supertypes and aliases followed, access asked (docs/languages/swift.md). It does not know the order in which a written name is looked up: that is `bind`, which the caller gives.
 */
import { swiftExtensionSegment, swiftKey, swiftKeySegments, swiftWritten, swiftWrittenParts } from './swift-facts.mjs';
import type { SwiftAccess, SwiftDeclaration, SwiftFileFacts, SwiftKind, SwiftMember, SwiftMemberKind, SwiftSegment, SwiftWritten } from './swift-facts.mjs';

/** What a written name stands for: one type, or why none. */
export type SwiftBound = { type: SwiftType } | { why: 'outside' | 'unfollowed' } | { why: 'ambiguous'; files: string[] };

/** A supertype from outside as `file` writes it, `''` where the source gives no name. */
export interface SwiftStranger { written: SwiftWritten | ''; file: string }

/** What the types cannot tell from records alone. */
export interface SwiftWorld {
  /** The module of a file, undefined for a file in no target. */
  moduleOf(file: string): string | undefined;
  packageOf(file: string): string | undefined;
  /** How `file` sees the module `module`, which is not its own: by an import of its own or one passed on by `@_exported`, `testable` with `@testable`; undefined when it does not import it. */
  sight(file: string, module: string): 'public' | 'testable' | undefined;
  /** Whether the module of `file` loads `module`: any of its files imports it, or a module it loads does. The members of a type are seen through such an import of another file too. */
  loads(file: string, module: string): boolean;
  /**
   * The order of lookup for `written`, in the place of a type, at `within` of `file` (`''` at the top). It asks `types` back, which is called while `makeSwiftTypes` is still binding extensions, so it keeps no answer of its own. It binds an alias to the alias itself, not to what it stands for.
   */
  bind(written: SwiftWritten, file: string, within: string, types: SwiftTypes): SwiftBound;
}

/** One type, or what else one name in one place declares: every declaration of it (one per branch of an `#if`), none of its extensions. */
export interface SwiftType {
  readonly id: string;
  readonly name: string;
  /** The module that declares it: for a type an extension adds, the module of the extension. */
  readonly module: string | undefined;
  readonly kind: SwiftKind;
  /** The files that declare it, sorted. */
  readonly files: string[];
}

/** A member that is no type, where one is declared. */
export interface SwiftValue { file: string; kind: SwiftMemberKind }

export interface SwiftMemberAnswer {
  type?: SwiftType;
  /** The members of that name that are no types, when `values` were asked for. */
  values: SwiftValue[];
  /** The files of two or more types that fit; `type` is then absent. */
  ambiguous?: string[];
  /** A supertype from outside may hold the name too, unseen. */
  outside?: true;
  /** The supertypes from outside that `outside` comes from. */
  strangers?: SwiftStranger[];
  /** Something unread may hold the name: a damaged body, or a supertype that cannot be told. A search stops here unless `type` or `values` answer. */
  unfollowed?: true;
}

/** How a member is asked for: `protocols` looks into the protocols a type adopts (inside a protocol they are always looked into), `values` counts members that are no types. An expression asks for both, the place of a type for neither. */
export interface SwiftAsk {
  protocols: boolean;
  values: boolean;
  /** What the member is named on. A type (`Order.total`): a property of a value does not fit, a function does, because `Order.save` without a call is the function itself. A value, as in a key path (`\\Order.total`): nothing of the type itself fits. Without it every member does. */
  on?: 'type' | 'value';
}

/** The types a type stands for: itself, or what an alias leads to, several for `A & B` and for the branches of an `#if`. `library` names those from outside. */
export interface SwiftRefs { types: SwiftType[]; library: SwiftWritten[]; ambiguous?: string[]; outside?: true; strangers?: SwiftStranger[]; unfollowed?: true }

/** One type around a place, the innermost first. */
export interface SwiftAround {
  /** The key of this level in the file. */
  key: string;
  /** The type, or for an extension the types it extends; empty when the extended type is not the repository's. */
  types: SwiftType[];
  /** Its type parameters, for an extension those of the extended type and of the types around that one. */
  params: Set<string>;
  /** The extended type when it comes from outside, without the module: `Swift.Array` and `Array` are one. */
  library?: SwiftWritten;
  /** What `Self` must be in the extension. */
  self?: SwiftRefs;
  /** The type, or the extended type, cannot be told. */
  unfollowed?: true;
}

export interface SwiftTypes {
  /** The files whose record could not be read: they may declare anything. */
  readonly unknown: ReadonlySet<string>;
  /** The type `name` at the top of `module` that `file` may see. */
  top(module: string | undefined, name: string, file: string): SwiftType | undefined;
  /** The files of `module` that declare a function or a variable `name` at their top that `file` may see, or only the one of the two that `kind` says. */
  values(module: string | undefined, name: string, file: string, kind?: 'func' | 'value'): string[];
  /** The same for a macro `name`. */
  macros(module: string | undefined, name: string, file: string): string[];
  /** Whether a damaged file of `module` that `file` may see may declare `name` at its top. */
  unseen(module: string | undefined, name: string, file: string): boolean;
  /** The member `name` of `type`: its own, from any of its extensions, from its superclasses and, where asked, from its protocols. */
  member(type: SwiftType, name: string, file: string, ask: SwiftAsk): SwiftMemberAnswer;
  /** The member `name` the repository's extensions add to a type from outside that `file` writes as `written`. */
  library(written: SwiftWritten, name: string, file: string, on?: 'type' | 'value'): SwiftMemberAnswer;
  deref(type: SwiftType): SwiftRefs;
  /** The types around `within` of `file`, innermost first. A segment `local <line>` is no type. */
  around(file: string, within: string): SwiftAround[];
  /** How many declarations, members and candidates were looked at: what the work of a lookup is counted in. */
  readonly steps: number;
}

/** Where a declaration or an extension stands, and with what it names its supertypes. */
interface Written { written: SwiftWritten; file: string; within: string }

interface Declared { file: string; declaration: SwiftDeclaration; within: string }

interface Type extends SwiftType {
  declared: Declared[];
  files: string[];
  /** The type it stands in. */
  outer: Type | undefined;
}

/** What one type holds, from its declarations and from the extensions bound to it, added as they are bound. */
interface Holder {
  nested: Map<string, Type[]>;
  values: Map<string, { file: string; member: SwiftMember }[]>;
  supers: Written[];
  unseen: Set<string>;
}

/** The extensions of one file that write one name and say the same of `Self`: their members and nested types are bound together. */
interface Unit {
  file: string;
  written: SwiftWritten;
  selfTypes: readonly SwiftWritten[];
  key: string;
  supers: SwiftWritten[];
  members: SwiftMember[];
  unseen: string[];
  declarations: { declaration: SwiftDeclaration; segments: SwiftSegment[] }[];
  /** The extended types once bound. */
  targets?: Type[];
  /** The types from outside its contents are listed under, until it is bound. */
  library?: SwiftWritten[] | undefined;
  /** Every type from outside it was ever listed under: an alias found later may lead to another one. */
  listed: Set<SwiftWritten>;
}

/** How many rounds of binding one set of extensions may take, each waiting for the one before. Projects people write need five or fewer. */
const MOST_ROUNDS = 64;

const SEP = '\u0001';
const topId = (module: string | undefined): string => `top${SEP}${module ?? ''}`;
const libraryId = (name: SwiftWritten): string => `library${SEP}${name}`;
const sorted = (files: Iterable<string>): string[] => [...new Set(files)].sort();

const isAlias = (type: Type): boolean => type.declared.some((d) => d.declaration.kind === 'typealias');

/** What two passes of binding share: `late` extensions are bound when no other can be, and `untold` ones never. */
interface Passes { late: Set<string>; untold: Set<string>; steps: number }

/**
 * An extension is bound as soon as its name leads to a type, and one bound later may bring a nearer type of that name. Such an extension moved: the types are put together again with it bound last, and if it moves again it cannot be told.
 */
export function makeSwiftTypes(records: ReadonlyMap<string, SwiftFileFacts | undefined>, world: SwiftWorld): SwiftTypes {
  const passes: Passes = { late: new Set(), untold: new Set(), steps: 0 };
  for (;;) {
    const { types, moved } = putTogether(records, world, passes);
    if (moved.length === 0) return types;
    passes.steps = types.steps;
    for (const unit of moved) (passes.late.has(unit) ? passes.untold : passes.late).add(unit);
  }
}

function putTogether(records: ReadonlyMap<string, SwiftFileFacts | undefined>, world: SwiftWorld, passes: Passes): { types: SwiftTypes; moved: string[] } {
  let { steps } = passes;
  const unknown = new Set<string>();
  /** `module\0name` → the damaged files that may declare the name at their top. */
  const unseenAtTop = new Map<string, string[]>();
  const holders = new Map<string, Holder>();
  const byId = new Map<string, Type>();
  /** `file\0key` → the types a key of that file declares into. */
  const atKey = new Map<string, Type[]>();
  /** `file\0extension <name>` → the unit. */
  const units = new Map<string, Unit>();
  /** `file\0name` → the types of that name declared in functions of the file. */
  const locals = new Map<string, Type[]>();
  /** The alias whose target is being looked up: that lookup does not find it. What the lookup needs to know on its way, a supertype or another alias, is looked up without this. */
  let hidden: Type | undefined;
  const beyond = new Set<string>();
  const derefs = new Map<string, SwiftRefs>();
  const answers = new Map<string, SwiftMemberAnswer>();
  const superRefs = new Map<string, Supers>();
  const askingSupers = new Set<string>();
  const askingDeref = new Set<string>();
  const selfRefs = new Map<Unit, SwiftRefs>();
  const askingSelf = new Set<Unit>();
  /** How often a circle cut an answer short. Such an answer holds only for the question it was part of, so it is not kept: a kept one would make the next answer depend on what was asked before. */
  let cuts = 0;

  const holder = (id: string): Holder => {
    let h = holders.get(id);
    if (h === undefined) holders.set(id, (h = { nested: new Map(), values: new Map(), supers: [], unseen: new Set() }));
    return h;
  };

  const addMembers = (to: Holder, file: string, members: readonly SwiftMember[], unseen: readonly string[]): void => {
    for (const member of members) {
      steps++;
      let list = to.values.get(member.name);
      if (list === undefined) to.values.set(member.name, (list = []));
      list.push({ file, member });
    }
    for (const name of unseen) to.unseen.add(name);
  };

  /** Puts `declaration` under `parent`, and returns the type it is part of. */
  const addDeclaration = (parent: string, file: string, declaration: SwiftDeclaration, name: string, within: string): Type => {
    steps++;
    const module = world.moduleOf(file);
    const id = `${parent}${SEP}${module ?? ''}${SEP}${name}${SEP}${declaration.kind === 'func' || declaration.kind === 'value' || declaration.kind === 'macro' ? declaration.kind : ''}${declaration.access === 'private' ? `${SEP}${file}` : ''}`;
    let type = byId.get(id);
    if (type === undefined) {
      byId.set(id, (type = { id, name, module, kind: declaration.kind, declared: [], files: [], outer: byId.get(parent) }));
      const into = holder(parent);
      let list = into.nested.get(name);
      if (list === undefined) into.nested.set(name, (list = []));
      list.push(type);
    }
    type.declared.push({ file, declaration, within });
    if (type.files[type.files.length - 1] !== file) type.files.push(file);
    const own = holder(id);
    for (const written of declaration.supers) own.supers.push({ written, file, within });
    addMembers(own, file, declaration.members, declaration.unseen);
    return type;
  };

  /** Indexes declarations whose parents are indexed before them. `root` gives the parents of a first segment that is no type's name. */
  const addAll = (file: string, declarations: { declaration: SwiftDeclaration; segments: SwiftSegment[] }[], root: readonly string[] | undefined): void => {
    for (const { declaration, segments } of [...declarations].sort((x, y) => x.segments.length - y.segments.length)) {
      const name = segments[segments.length - 1] as string;
      const prefix = segments.slice(0, -1);
      const within = swiftKey(prefix);
      const before = prefix[prefix.length - 1];
      let parents: readonly string[];
      if (before === undefined) parents = [topId(world.moduleOf(file))];
      else if (typeof before === 'string') parents = (atKey.get(`${file}\0${within}`) ?? []).map((t) => t.id);
      else if ('local' in before) parents = [`local${SEP}${file}${SEP}${within}`];
      else parents = root ?? [];
      const key = `${file}\0${declaration.key}`;
      for (const parent of parents) {
        const type = addDeclaration(parent, file, declaration, name, within);
        const at = atKey.get(key);
        if (at === undefined) atKey.set(key, [type]);
        else if (!at.includes(type)) at.push(type);
        if (typeof before === 'object' && 'local' in before) {
          const same = locals.get(`${file}\0${name}`);
          if (same === undefined) locals.set(`${file}\0${name}`, [type]);
          else if (!same.includes(type)) same.push(type);
        }
      }
    }
  };

  const unitOf = (file: string, written: SwiftWritten, selfTypes: readonly SwiftWritten[] = []): Unit => {
    const key = swiftKey([swiftExtensionSegment({ name: written, selfTypes: [...selfTypes] })]);
    let unit = units.get(`${file}\0${key}`);
    if (unit === undefined) units.set(`${file}\0${key}`, (unit = { file, written, selfTypes, key, supers: [], members: [], unseen: [], declarations: [], listed: new Set() }));
    return unit;
  };

  for (const file of [...records.keys()].sort()) {
    const facts = records.get(file);
    if (facts === undefined) {
      unknown.add(file);
      continue;
    }
    const module = world.moduleOf(file);
    for (const name of facts.unseen) {
      const key = `${module ?? ''}\0${name}`;
      let files = unseenAtTop.get(key);
      if (files === undefined) unseenAtTop.set(key, (files = []));
      files.push(file);
    }
    for (const extension of facts.extensions) {
      const unit = unitOf(file, extension.name, extension.selfTypes);
      for (const s of extension.supers) unit.supers.push(s);
      for (const m of extension.members) unit.members.push(m);
      for (const n of extension.unseen) unit.unseen.push(n);
    }
    const plain: { declaration: SwiftDeclaration; segments: SwiftSegment[] }[] = [];
    for (const declaration of facts.declarations) {
      const segments = swiftKeySegments(declaration.key);
      const first = segments[0]!;
      if (typeof first !== 'string' && 'extension' in first) unitOf(file, first.extension, first.selfTypes).declarations.push({ declaration, segments });
      else plain.push({ declaration, segments });
    }
    addAll(file, plain, undefined);
  }

  const attach = (unit: Unit, ids: readonly string[]): void => {
    for (const id of ids) {
      const into = holder(id);
      addMembers(into, unit.file, unit.members, unit.unseen);
      for (const written of unit.supers) into.supers.push({ written, file: unit.file, within: '' });
    }
    if (unit.library !== undefined) for (const { declaration } of unit.declarations) atKey.delete(`${unit.file}\0${declaration.key}`);
    addAll(unit.file, unit.declarations, ids);
  };

  /** `member`: of a type, which another file of the module may bring into sight. */
  const visible = (file: string, declaredIn: string, access: SwiftAccess, member = false): boolean => {
    if (declaredIn === file) return true;
    if (access === 'private') return false;
    const module = world.moduleOf(declaredIn);
    if (module === world.moduleOf(file)) return true;
    if (module === undefined) return false;
    const sight = world.sight(file, module);
    if (sight === 'testable') return true;
    if (access === 'internal') return false;
    if (sight === undefined && !(member && world.loads(file, module))) return false;
    return access === 'public' || world.packageOf(declaredIn) === world.packageOf(file);
  };

  /** Of types of one name in one place, those `file` may see, its own module's before the others. */
  const seen = (types: readonly Type[] | undefined, file: string, member = false): Type[] => {
    if (types === undefined) return [];
    const module = world.moduleOf(file);
    const out = types.filter((type) => (type === hidden ? (cuts++, false) : type.declared.some((d) => (steps++, visible(file, d.file, d.declaration.access, member)))));
    const own = out.filter((type) => type.module === module);
    return own.length > 0 ? own : out;
  };

  /** The name of a type from outside, as one key whichever way a file writes it. */
  const libraryName = (written: SwiftWritten, file: string): SwiftWritten => {
    const { names } = swiftWrittenParts(written);
    const module = names.length > 1 && (names[0] === 'Swift' || records.get(file)?.imports.some((i) => swiftWrittenParts(i.path).names[0] === names[0]));
    return swiftWritten(module ? names.slice(1) : names);
  };

  const isValue = (type: Type): boolean => type.kind === 'func' || type.kind === 'value' || type.kind === 'macro';

  const topOf = (module: string | undefined, name: string, file: string, accept: (type: Type) => boolean): Type[] =>
    seen(holders.get(topId(module))?.nested.get(name)?.filter(accept), file);

  /** `library`: only those the repository adds something to. */
  interface Supers { classes: Type[]; protocols: Type[]; library: SwiftWritten[]; strangers: SwiftStranger[]; outside: boolean; unfollowed: boolean }

  /** `bind`, and the types of the same function: a record does not say which of them stand in one function, so a name that may also be another type is not told. */
  const bindIn = (written: SwiftWritten, file: string, within: string): SwiftBound => {
    const bound = world.bind(written, file, within, api);
    const { module, names } = swiftWrittenParts(written);
    const local = module === undefined && within.includes('local ') ? locals.get(`${file}\0${names[0]!}`) : undefined;
    if (local === undefined) return bound;
    return local.length === 1 && names.length === 1 && 'why' in bound && bound.why === 'outside' ? { type: local[0]! } : { why: 'unfollowed' };
  };

  const supersOf = (id: string): Supers => {
    const kept = superRefs.get(id);
    if (kept !== undefined) return kept;
    const out: Supers = { classes: [], protocols: [], library: [], strangers: [], outside: false, unfollowed: false };
    if (askingSupers.has(id)) {
      cuts++;
      return { ...out, unfollowed: true };
    }
    const before = cuts;
    askingSupers.add(id);
    const was = hidden;
    hidden = undefined;
    for (const { written, file, within } of holders.get(id)?.supers ?? []) {
      steps++;
      const bound = bindIn(written, file, within);
      if ('why' in bound) {
        if (bound.why !== 'outside') out.unfollowed = true;
        else {
          out.outside = true;
          out.strangers.push({ written, file });
          out.library.push(libraryName(written, file));
        }
        continue;
      }
      const refs = deref(bound.type);
      out.library.push(...refs.library);
      if (refs.strangers !== undefined) (out.strangers ??= []).push(...refs.strangers);
      if (refs.outside) out.outside = true;
      if (refs.unfollowed || refs.ambiguous !== undefined) out.unfollowed = true;
      for (const type of refs.types as Type[]) {
        const into = type.kind === 'protocol' ? out.protocols : out.classes;
        if (!into.includes(type)) into.push(type);
      }
    }
    out.library = [...new Set(out.library)].filter((name) => holders.has(libraryId(name)));
    askingSupers.delete(id);
    hidden = was;
    if (cuts === before) superRefs.set(id, out);
    return out;
  };

  const deref = (type: SwiftType): SwiftRefs => {
    const start = type as Type;
    if (!isAlias(start)) return { types: [start], library: [] };
    const kept = derefs.get(start.id);
    if (kept !== undefined) return kept;
    if (askingDeref.has(start.id)) {
      cuts++;
      return { types: [], library: [], unfollowed: true };
    }
    const before = cuts;
    askingDeref.add(start.id);
    const was = hidden;
    const types: Type[] = [];
    const library: SwiftWritten[] = [];
    const strangers: SwiftStranger[] = [];
    let unfollowed = false;
    const ambiguous: string[] = [];
    const aliases = [start];
    const met = new Set([start.id]);
    // Whether every alias before the one read now only named the next: then each of them stands for what the last one does.
    let chain = true;
    let kin: SwiftRefs | undefined;
    for (let i = 0; i < aliases.length && kin === undefined; i++) {
      const alias = aliases[i]!;
      hidden = alias;
      if (i > 0) {
        const before = aliases[i - 1]!.declared;
        chain &&= before.length === 1 && before[0]!.declaration.kind === 'typealias' && before[0]!.declaration.alias.length === 1;
      }
      const only = alias.declared.length === 1 && alias.declared[0]!.declaration.alias.length === 1;
      for (const { file, declaration, within } of alias.declared) {
        if (declaration.kind !== 'typealias') {
          if (!types.includes(alias)) types.push(alias);
          continue;
        }
        if (declaration.alias.length === 0) strangers.push({ written: '', file });
        for (const written of declaration.alias) {
          steps++;
          const { module, names } = swiftWrittenParts(written);
          if (module === undefined && declaration.params.includes(names[0]!)) {
            strangers.push({ written: '', file });
            continue;
          }
          const bound = bindIn(written, file, within);
          if ('why' in bound) {
            if (bound.why === 'outside') {
              strangers.push({ written, file });
              library.push(libraryName(written, file));
            } else if (bound.why === 'unfollowed') unfollowed = true;
            else if ('files' in bound) ambiguous.push(...bound.files);
          } else if (!met.has(bound.type.id)) {
            met.add(bound.type.id);
            if (!isAlias(bound.type as Type)) types.push(bound.type as Type);
            else if (only && types.length + library.length + strangers.length + ambiguous.length === 0 && !unfollowed && (kin = derefs.get(bound.type.id)) !== undefined) continue;
            else aliases.push(bound.type as Type);
          }
        }
      }
    }
    askingDeref.delete(start.id);
    hidden = was;
    let out = kin;
    if (out === undefined) {
      out = { types, library };
      if (ambiguous.length > 0) out.ambiguous = sorted(ambiguous);
      const outside = strangers.length > 0;
      if (outside) Object.assign(out, { outside: true, strangers });
      if (unfollowed || (types.length === 0 && !outside && ambiguous.length === 0)) out.unfollowed = true;
    }
    if (cuts === before) for (const alias of chain ? aliases : [start]) derefs.set(alias.id, out);
    return out;
  };

  /** What `Self` must be in the extensions of `unit`, looked up from inside them, where the extended type is seen and this is not. */
  const selfOf = (unit: Unit): SwiftRefs | undefined => {
    if (unit.selfTypes.length === 0) return undefined;
    const kept = selfRefs.get(unit);
    if (kept !== undefined) return kept;
    if (askingSelf.has(unit)) {
      cuts++;
      return undefined;
    }
    const before = cuts;
    askingSelf.add(unit);
    const was = hidden;
    hidden = undefined;
    const out: SwiftRefs = { types: [], library: [] };
    for (const written of unit.selfTypes) {
      steps++;
      const bound = world.bind(written, unit.file, unit.key, api);
      const refs: SwiftRefs = 'type' in bound ? deref(bound.type) : bound.why === 'outside' ? { types: [], library: [libraryName(written, unit.file)], outside: true, strangers: [{ written, file: unit.file }] } : { types: [], library: [], unfollowed: true };
      out.types.push(...refs.types);
      out.library.push(...refs.library);
      if (refs.strangers !== undefined) (out.strangers ??= []).push(...refs.strangers);
      if (refs.outside) out.outside = true;
      if (refs.unfollowed || refs.ambiguous !== undefined) out.unfollowed = true;
    }
    askingSelf.delete(unit);
    hidden = was;
    if (cuts === before) selfRefs.set(unit, out);
    return out;
  };

  /** Asks `roots` for `name`, each a holder; a holder that has it is not looked past. */
  const search = (roots: readonly { id: string; protocol: boolean }[], name: string, file: string, ask: SwiftAsk, flags: { outside: boolean; unfollowed: boolean; strangers?: SwiftStranger[] | undefined }): SwiftMemberAnswer => {
    const types: Type[] = [];
    const values: SwiftValue[] = [];
    let { outside, unfollowed } = flags;
    const strangers = new Set(flags.strangers);
    let stopped = false;
    const met = new Set<string>();
    const protocols: string[] = [];
    /** The nearest method of a value, named on the type: it is meant only when nothing of the type itself has the name. With what was known when it was met. */
    let method: { id: string; values: SwiftValue[]; outside: boolean; unfollowed: boolean } | undefined;
    const visit = (id: string, aliases = true): boolean => {
      steps++;
      const h = holders.get(id);
      if (h === undefined) return beyond.has(name) ? (stopped = true) : false;
      const nested = seen(h.nested.get(name)?.filter((t) => !isValue(t) && (aliases || !isAlias(t))), file, true);
      for (const type of nested) if (!types.includes(type)) types.push(type);
      let found = nested.length > 0;
      if (ask.values) {
        for (const { file: declaredIn, member } of h.values.get(name) ?? []) {
          steps++;
          if (ask.on === 'type' && member.kind === 'value' && !member.static) continue;
          if (ask.on === 'value' && member.static) continue;
          if (!visible(file, declaredIn, member.access, true)) continue;
          if (ask.on === 'type' && member.kind === 'func' && !member.static) {
            method ??= { id, values: [], outside, unfollowed };
            if (method.id === id) method.values.push({ file: declaredIn, kind: 'func' });
            continue;
          }
          values.push({ file: declaredIn, kind: member.kind });
          found = true;
        }
      }
      if (!found && (h.unseen.has(name) || beyond.has(name))) found = stopped = true;
      return found;
    };
    const walk = (queue: string[], classes: boolean): void => {
      for (let i = 0; i < queue.length; i++) {
        const id = queue[i]!;
        if (met.has(id)) continue;
        met.add(id);
        if (visit(id)) continue;
        const up = supersOf(id);
        outside ||= up.outside;
        for (const stranger of up.strangers) strangers.add(stranger);
        unfollowed ||= up.unfollowed;
        for (const written of up.library) {
          // A supertype from outside is a class or a protocol. Only an alias can be added to a protocol, so any other type is a member either way.
          if (classes) visit(libraryId(written), false);
          (classes ? protocols : queue).push(libraryId(written));
        }
        if (classes) for (const type of up.classes) queue.push(type.id);
        for (const type of up.protocols) (classes ? protocols : queue).push(type.id);
        if (!classes) for (const type of up.classes) queue.push(type.id);
      }
    };
    walk(roots.map((r) => r.id), true);
    if (types.length === 0 && values.length === 0 && !stopped && (ask.protocols || roots.some((r) => r.protocol))) walk(protocols, false);
    if (method !== undefined && types.length === 0 && values.length === 0) {
      values.push(...method.values);
      ({ outside, unfollowed } = method);
    }
    const out: SwiftMemberAnswer = { values: values.sort((x, y) => (x.file < y.file ? -1 : x.file > y.file ? 1 : 0)) };
    if (types.length === 1) out.type = types[0]!;
    else if (types.length > 1) out.ambiguous = sorted(types.flatMap((t) => t.files));
    if (outside) out.outside = true;
    if (strangers.size > 0) out.strangers = [...strangers];
    if (stopped || (unfollowed && types.length === 0 && values.length === 0)) out.unfollowed = true;
    return out;
  };

  const keep = (key: string, name: string, make: () => SwiftMemberAnswer): SwiftMemberAnswer => {
    if (hidden?.name === name) return make();
    const kept = answers.get(key);
    if (kept !== undefined) return kept;
    const before = cuts;
    const made = make();
    if (cuts === before) answers.set(key, made);
    return made;
  };

  const member = (type: SwiftType, name: string, file: string, ask: SwiftAsk): SwiftMemberAnswer =>
    keep(`${type.id}\0${name}\0${file}\0${ask.protocols ? 1 : 0}${ask.values ? 1 : 0}${ask.on ?? ''}`, name, () => {
      const refs = deref(type);
      const roots = [...(refs.types as Type[]).map((t) => ({ id: t.id, protocol: t.kind === 'protocol' })), ...refs.library.map((written) => ({ id: libraryId(written), protocol: false }))];
      return search(roots, name, file, ask, { outside: refs.outside === true, strangers: refs.strangers, unfollowed: refs.unfollowed === true || refs.ambiguous !== undefined });
    });

  const library = (written: SwiftWritten, name: string, file: string, on?: 'type' | 'value'): SwiftMemberAnswer =>
    keep(`${libraryId(libraryName(written, file))}\0${name}\0${file}\0${on ?? ''}`, name, () => search([{ id: libraryId(libraryName(written, file)), protocol: false }], name, file, { protocols: false, values: true, ...(on && { on }) }, { outside: false, unfollowed: false }));

  const paramsOf = (types: readonly Type[]): Set<string> => new Set(types.flatMap((t) => t.declared.flatMap((d) => d.declaration.params)));

  const api: SwiftTypes = {
    unknown,
    top: (module, name, file) => {
      const found = topOf(module, name, file, (t) => !isValue(t));
      return found.find((t) => t.files.includes(file)) ?? found[0];
    },
    values: (module, name, file, kind) => sorted(topOf(module, name, file, (t) => (kind === undefined ? t.kind === 'func' || t.kind === 'value' : t.kind === kind)).flatMap((t) => t.declared.filter((d) => visible(file, d.file, d.declaration.access)).map((d) => d.file))),
    macros: (module, name, file) => sorted(topOf(module, name, file, (t) => t.kind === 'macro').flatMap((t) => t.declared.filter((d) => visible(file, d.file, d.declaration.access)).map((d) => d.file))),
    unseen: (module, name, file) => (unseenAtTop.get(`${module ?? ''}\0${name}`) ?? []).some((declaredIn) => (steps++, visible(file, declaredIn, 'public'))),
    member,
    library,
    deref,
    around: (file, within) => {
      if (within === '') return [];
      const segments = swiftKeySegments(within);
      const out: SwiftAround[] = [];
      for (let length = segments.length; length > 0; length--) {
        const segment = segments[length - 1]!;
        if (typeof segment !== 'string' && 'local' in segment) continue;
        const key = swiftKey(segments.slice(0, length));
        if (typeof segment === 'string') {
          const types = atKey.get(`${file}\0${key}`) ?? [];
          // A damaged file does not record a type that is only possible: its members and supertypes are unknown.
          out.push({ key, types, params: paramsOf(types), ...(types.length === 0 && { unfollowed: true as const }) });
          continue;
        }
        const unit = units.get(`${file}\0${key}`);
        const types = unit?.targets ?? [];
        const all = new Set(types);
        for (const type of all) if (type.outer !== undefined) all.add(type.outer);
        const around: SwiftAround = { key, types, params: paramsOf([...all]) };
        if (types.length === 0) {
          if (unit?.library !== undefined) around.library = unit.library[0]!;
          else around.unfollowed = true;
        }
        const self = unit === undefined ? undefined : selfOf(unit);
        if (self !== undefined) around.self = self;
        out.push(around);
      }
      return out;
    },
    get steps() {
      return steps;
    },
  };

  /** What was answered holds until something is bound. */
  const forget = (): void => {
    for (const kept of [derefs, answers, superRefs, selfRefs]) kept.clear();
  };

  /** What an extension past the last round declares: nobody can say which type has it. */
  const leave = (unit: Unit): void => {
    for (const { name } of unit.members) beyond.add(name);
    for (const name of unit.unseen) beyond.add(name);
    for (const { segments } of unit.declarations) beyond.add(segments[segments.length - 1] as string);
  };

  const boundTo = (unit: Unit): SwiftRefs => {
    const answer = world.bind(unit.written, unit.file, '', api);
    if ('type' in answer) return deref(answer.type);
    return answer.why === 'outside' ? { types: [], library: [libraryName(unit.written, unit.file)], outside: true } : { types: [], library: [], unfollowed: true };
  };
  const idOf = (unit: Unit): string => `${unit.file}\0${unit.key}`;
  const pending = new Set([...units.values()].filter((unit) => !passes.untold.has(idOf(unit))));
  for (let round = 0; ; round++) {
    const found: [Unit, SwiftRefs][] = [...pending].map((unit) => [unit, boundTo(unit)]);
    const bindable = found.filter(([, refs]) => refs.types.length > 0);
    const early = bindable.filter(([unit]) => !passes.late.has(idOf(unit)));
    const now = round >= MOST_ROUNDS ? [] : early.length > 0 ? early : bindable;
    for (const [unit, refs] of now) {
      pending.delete(unit);
      unit.targets = refs.types as Type[];
      attach(unit, unit.targets.map((t) => t.id));
      unit.library = undefined;
    }
    if (now.length === 0) {
      const listed = found.filter(([unit, refs]) => refs.unfollowed !== true && refs.library.some((name) => !unit.listed.has(name)));
      for (const [unit, { library: names }] of listed) {
        attach(unit, names.map(libraryId));
        unit.library = names;
        for (const name of names) unit.listed.add(name);
      }
      if (listed.length === 0 || round >= MOST_ROUNDS) {
        if (round >= MOST_ROUNDS) for (const unit of pending) if (unit.library === undefined) leave(unit);
        break;
      }
    }
    forget();
  }
  forget();
  for (const type of byId.values()) type.files.sort();
  const moved = [...units.values()].filter((unit) => {
    if (unit.targets === undefined) return false;
    const { types } = boundTo(unit);
    return types.length !== unit.targets.length || types.some((type) => !unit.targets!.includes(type as Type));
  });
  return { types: api, moved: moved.map(idOf) };
}
