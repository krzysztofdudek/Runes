/**
 * The types of all records put together: every declaration under the type it belongs to, extensions bound to their types, supertypes and aliases followed, access asked (docs/languages/swift.md). It does not know the order in which a written name is looked up: that is `bind`, which the caller gives.
 */
import { swiftKey, swiftKeySegments, swiftWrittenParts } from './swift-facts.mjs';
import type { SwiftAccess, SwiftDeclaration, SwiftFileFacts, SwiftKind, SwiftMember, SwiftMemberKind, SwiftSegment, SwiftWritten } from './swift-facts.mjs';

/** What a written name stands for: one type, or why none. */
export type SwiftBound = { type: SwiftType } | { why: 'outside' | 'unfollowed' } | { why: 'ambiguous'; files: string[] };

/** What the types cannot tell from records alone. */
export interface SwiftWorld {
  /** The module of a file, undefined for a file in no target. */
  moduleOf(file: string): string | undefined;
  packageOf(file: string): string | undefined;
  /** How `file` sees the module `module`, which is not its own: by an import of its own or one passed on by `@_exported`, `testable` with `@testable`; undefined when it does not import it. */
  sight(file: string, module: string): 'public' | 'testable' | undefined;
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
  /** Something unread may hold the name: a damaged body, or a supertype that cannot be told. A search stops here unless `type` or `values` answer. */
  unfollowed?: true;
}

/** How a member is asked for: `protocols` looks into the protocols a type adopts (inside a protocol they are always looked into), `values` counts members that are no types. An expression asks for both, the place of a type for neither. */
export interface SwiftAsk { protocols: boolean; values: boolean }

/** The types a type stands for: itself, or what an alias leads to, several for `A & B` and for the branches of an `#if`. */
export interface SwiftRefs { types: SwiftType[]; ambiguous?: string[]; outside?: true; unfollowed?: true }

/** One type around a place, the innermost first. */
export interface SwiftAround {
  /** The key of this level in the file. */
  key: string;
  /** The type, or for an extension the types it extends; empty when the extended type is not the repository's. */
  types: SwiftType[];
  /** Its type parameters, for an extension those of the extended type. */
  params: Set<string>;
  /** The extended type as written, when it comes from outside. */
  library?: SwiftWritten;
  /** The extended type cannot be told. */
  unfollowed?: true;
}

export interface SwiftTypes {
  /** The files whose record could not be read: they may declare anything. */
  readonly unknown: ReadonlySet<string>;
  /** The type `name` at the top of `module` that `file` may see. */
  top(module: string | undefined, name: string, file: string): SwiftType | undefined;
  /** The files of `module` that declare a function or a variable `name` at their top that `file` may see. */
  values(module: string | undefined, name: string, file: string): string[];
  /** The same for a macro `name`. */
  macros(module: string | undefined, name: string, file: string): string[];
  /** Whether a damaged file of `module` that `file` may see may declare `name` at its top. */
  unseen(module: string | undefined, name: string, file: string): boolean;
  /** The member `name` of `type`: its own, from any of its extensions, from its superclasses and, where asked, from its protocols. */
  member(type: SwiftType, name: string, file: string, ask: SwiftAsk): SwiftMemberAnswer;
  /** The member `name` the repository's extensions add to a type from outside, written `written`. */
  library(written: SwiftWritten, name: string, file: string): SwiftMemberAnswer;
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
}

/** What one type holds, from its declarations and from the extensions bound to it, added as they are bound. */
interface Holder {
  nested: Map<string, Type[]>;
  values: Map<string, { file: string; member: SwiftMember }[]>;
  supers: Written[];
  unseen: Set<string>;
}

/** The extensions of one file that write one name: their members and nested types are bound together. */
interface Unit {
  file: string;
  written: SwiftWritten;
  key: string;
  supers: SwiftWritten[];
  members: SwiftMember[];
  unseen: string[];
  declarations: { declaration: SwiftDeclaration; segments: SwiftSegment[] }[];
  /** The extended types once bound; else what the last try said. */
  targets?: Type[];
  miss?: 'outside' | 'unknown';
  /** Its contents were listed under the written name, as a type from outside. */
  listed?: boolean;
}

const SEP = '\u0001';
const topId = (module: string | undefined): string => `top${SEP}${module ?? ''}`;
const libraryId = (written: SwiftWritten): string => `library${SEP}${written}`;
const libraryKey = (written: SwiftWritten): string => written.slice(written.indexOf('::') === -1 ? 0 : written.indexOf('::') + 2);
const sorted = (files: Iterable<string>): string[] => [...new Set(files)].sort();

export function makeSwiftTypes(records: ReadonlyMap<string, SwiftFileFacts | undefined>, world: SwiftWorld): SwiftTypes {
  let steps = 0;
  let settled = false;
  const unknown = new Set<string>();
  /** `module\0name` → the damaged files that may declare the name at their top. */
  const unseenAtTop = new Map<string, string[]>();
  const holders = new Map<string, Holder>();
  const byId = new Map<string, Type>();
  /** `file\0key` → the types a key of that file declares into. */
  const atKey = new Map<string, Type[]>();
  /** `file\0extension <name>` → the unit. */
  const units = new Map<string, Unit>();
  /** The aliases being followed: a lookup does not find them. */
  const busy = new Set<string>();
  const derefs = new Map<string, SwiftRefs>();
  const answers = new Map<string, SwiftMemberAnswer>();
  const superRefs = new Map<string, Supers>();
  const askingSupers = new Set<string>();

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
      byId.set(id, (type = { id, name, module, kind: declaration.kind, declared: [], files: [] }));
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
      const name = segments[segments.length - 1];
      if (typeof name !== 'string') continue;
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
      }
    }
  };

  const unitOf = (file: string, written: SwiftWritten): Unit => {
    const key = swiftKey([{ extension: written }]);
    let unit = units.get(`${file}\0${key}`);
    if (unit === undefined) units.set(`${file}\0${key}`, (unit = { file, written, key, supers: [], members: [], unseen: [], declarations: [] }));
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
      const unit = unitOf(file, extension.name);
      for (const s of extension.supers) unit.supers.push(s);
      for (const m of extension.members) unit.members.push(m);
      for (const n of extension.unseen) unit.unseen.push(n);
    }
    const plain: { declaration: SwiftDeclaration; segments: SwiftSegment[] }[] = [];
    for (const declaration of facts.declarations) {
      const segments = swiftKeySegments(declaration.key);
      const first = segments[0]!;
      if (typeof first !== 'string' && 'extension' in first) unitOf(file, first.extension).declarations.push({ declaration, segments });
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
    if (unit.listed) for (const { declaration } of unit.declarations) atKey.delete(`${unit.file}\0${declaration.key}`);
    addAll(unit.file, unit.declarations, ids);
  };

  const visible = (file: string, declaredIn: string, access: SwiftAccess): boolean => {
    if (declaredIn === file) return true;
    if (access === 'private') return false;
    const module = world.moduleOf(declaredIn);
    if (module === world.moduleOf(file)) return true;
    if (module === undefined) return false;
    const sight = world.sight(file, module);
    if (sight === undefined) return false;
    if (access === 'public') return true;
    if (access === 'package') return world.packageOf(declaredIn) === world.packageOf(file);
    return sight === 'testable';
  };

  /** Of types of one name in one place, those `file` may see, its own module's before the others. */
  const seen = (types: readonly Type[] | undefined, file: string): Type[] => {
    if (types === undefined) return [];
    const module = world.moduleOf(file);
    const out = types.filter((type) => !busy.has(type.id) && type.declared.some((d) => (steps++, visible(file, d.file, d.declaration.access))));
    const own = out.filter((type) => type.module === module);
    return own.length > 0 ? own : out;
  };

  const isValue = (type: Type): boolean => type.kind === 'func' || type.kind === 'value' || type.kind === 'macro';

  const topOf = (module: string | undefined, name: string, file: string, accept: (type: Type) => boolean): Type[] =>
    seen(holders.get(topId(module))?.nested.get(name)?.filter(accept), file);

  interface Supers { classes: Type[]; protocols: Type[]; outside: boolean; unfollowed: boolean }

  const supersOf = (id: string): Supers => {
    const kept = superRefs.get(id);
    if (kept !== undefined) return kept;
    const out: Supers = { classes: [], protocols: [], outside: false, unfollowed: false };
    if (askingSupers.has(id)) return out;
    askingSupers.add(id);
    for (const { written, file, within } of holders.get(id)?.supers ?? []) {
      steps++;
      const bound = world.bind(written, file, within, api);
      if ('why' in bound) {
        if (bound.why === 'outside') out.outside = true;
        else out.unfollowed = true;
        continue;
      }
      const refs = deref(bound.type);
      if (refs.outside) out.outside = true;
      if (refs.unfollowed || refs.ambiguous !== undefined) out.unfollowed = true;
      for (const type of refs.types as Type[]) {
        const into = type.kind === 'protocol' ? out.protocols : out.classes;
        if (!into.includes(type)) into.push(type);
      }
    }
    askingSupers.delete(id);
    if (settled && busy.size === 0 && askingSupers.size === 0) superRefs.set(id, out);
    return out;
  };

  const deref = (type: SwiftType): SwiftRefs => {
    const start = type as Type;
    if (start.kind !== 'typealias') return { types: [start] };
    const kept = derefs.get(start.id);
    if (kept !== undefined) return kept;
    if (busy.has(start.id)) return { types: [], unfollowed: true };
    const types: Type[] = [];
    let outside = false;
    let unfollowed = false;
    const ambiguous: string[] = [];
    const aliases = [start];
    const met = new Set([start.id]);
    for (let i = 0; i < aliases.length; i++) {
      const alias = aliases[i]!;
      busy.add(alias.id);
      for (const { file, declaration, within } of alias.declared) {
        if (declaration.alias.length === 0) outside = true;
        for (const written of declaration.alias) {
          steps++;
          const bound = world.bind(written, file, within, api);
          if ('why' in bound) {
            if (bound.why === 'outside') outside = true;
            else if (bound.why === 'unfollowed') unfollowed = true;
            else if ('files' in bound) ambiguous.push(...bound.files);
          } else if (!met.has(bound.type.id)) {
            met.add(bound.type.id);
            if (bound.type.kind === 'typealias') aliases.push(bound.type as Type);
            else types.push(bound.type as Type);
          }
        }
      }
      busy.delete(alias.id);
    }
    const out: SwiftRefs = { types };
    if (ambiguous.length > 0) out.ambiguous = sorted(ambiguous);
    if (outside) out.outside = true;
    if (unfollowed || (types.length === 0 && !outside && ambiguous.length === 0)) out.unfollowed = true;
    if (settled && busy.size === 0 && askingSupers.size === 0) derefs.set(start.id, out);
    return out;
  };

  /** Asks `roots` for `name`, each a holder; a holder that has it is not looked past. */
  const search = (roots: readonly { id: string; protocol: boolean }[], name: string, file: string, ask: SwiftAsk, flags: { outside: boolean; unfollowed: boolean }): SwiftMemberAnswer => {
    const types: Type[] = [];
    const values: SwiftValue[] = [];
    let { outside, unfollowed } = flags;
    let stopped = false;
    const met = new Set<string>();
    const protocols: string[] = [];
    const visit = (id: string): boolean => {
      steps++;
      const h = holders.get(id);
      if (h === undefined) return false;
      const nested = seen(h.nested.get(name)?.filter((t) => !isValue(t)), file);
      for (const type of nested) if (!types.includes(type)) types.push(type);
      let found = nested.length > 0;
      if (ask.values) {
        for (const { file: declaredIn, member } of h.values.get(name) ?? []) {
          steps++;
          if (!visible(file, declaredIn, member.access)) continue;
          values.push({ file: declaredIn, kind: member.kind });
          found = true;
        }
      }
      if (!found && h.unseen.has(name)) found = stopped = true;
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
        unfollowed ||= up.unfollowed;
        if (classes) for (const type of up.classes) queue.push(type.id);
        for (const type of up.protocols) (classes ? protocols : queue).push(type.id);
        if (!classes) for (const type of up.classes) queue.push(type.id);
      }
    };
    walk(roots.map((r) => r.id), true);
    if (types.length === 0 && values.length === 0 && !stopped && (ask.protocols || roots.some((r) => r.protocol))) walk(protocols, false);
    const out: SwiftMemberAnswer = { values: values.sort((x, y) => (x.file < y.file ? -1 : x.file > y.file ? 1 : 0)) };
    if (types.length === 1) out.type = types[0]!;
    else if (types.length > 1) out.ambiguous = sorted(types.flatMap((t) => t.files));
    if (outside) out.outside = true;
    if (stopped || (unfollowed && types.length === 0 && values.length === 0)) out.unfollowed = true;
    return out;
  };

  const keep = (key: string, make: () => SwiftMemberAnswer): SwiftMemberAnswer => {
    if (!settled || busy.size > 0 || askingSupers.size > 0) return make();
    let kept = answers.get(key);
    if (kept === undefined) answers.set(key, (kept = make()));
    return kept;
  };

  const member = (type: SwiftType, name: string, file: string, ask: SwiftAsk): SwiftMemberAnswer =>
    keep(`${type.id}\0${name}\0${file}\0${ask.protocols ? 1 : 0}${ask.values ? 1 : 0}`, () => {
      const refs = deref(type);
      const answer = search((refs.types as Type[]).map((t) => ({ id: t.id, protocol: t.kind === 'protocol' })), name, file, ask, { outside: refs.outside === true, unfollowed: refs.unfollowed === true || refs.ambiguous !== undefined });
      return answer;
    });

  const library = (written: SwiftWritten, name: string, file: string): SwiftMemberAnswer =>
    keep(`${libraryId(libraryKey(written))}\0${name}\0${file}`, () => search([{ id: libraryId(libraryKey(written)), protocol: false }], name, file, { protocols: false, values: true }, { outside: false, unfollowed: false }));

  const paramsOf = (types: readonly Type[]): Set<string> => new Set(types.flatMap((t) => t.declared.flatMap((d) => d.declaration.params)));

  const api: SwiftTypes = {
    unknown,
    top: (module, name, file) => {
      const found = topOf(module, name, file, (t) => !isValue(t));
      return found.find((t) => t.files.includes(file)) ?? found[0];
    },
    values: (module, name, file) => sorted(topOf(module, name, file, (t) => t.kind === 'func' || t.kind === 'value').flatMap((t) => t.declared.filter((d) => visible(file, d.file, d.declaration.access)).map((d) => d.file))),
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
          out.push({ key, types, params: paramsOf(types) });
          continue;
        }
        const unit = units.get(`${file}\0${key}`);
        const types = unit?.targets ?? [];
        const around: SwiftAround = { key, types, params: paramsOf(types) };
        if (types.length === 0) {
          if (unit?.miss === 'outside') around.library = segment.extension;
          else around.unfollowed = true;
        }
        out.push(around);
      }
      return out;
    },
    get steps() {
      return steps;
    },
  };

  const pending = new Set(units.values());
  binding: for (;;) {
      const bound: [Unit, Type[]][] = [];
      for (const unit of pending) {
        const answer = world.bind(unit.written, unit.file, '', api);
        const refs: SwiftRefs = 'why' in answer ? { types: [] } : deref(answer.type);
        if (refs.types.length > 0) bound.push([unit, refs.types as Type[]]);
        else unit.miss = ('why' in answer ? answer.why === 'outside' : refs.outside === true && refs.unfollowed !== true) ? 'outside' : 'unknown';
      }
      for (const [unit, targets] of bound) {
        pending.delete(unit);
        unit.targets = targets;
        attach(unit, targets.map((t) => t.id));
        unit.listed = false;
      }
      if (bound.length > 0) continue;
      let listed = false;
      for (const unit of pending) {
        if (unit.miss !== 'outside' || unit.listed) continue;
        listed = true;
        attach(unit, [libraryId(libraryKey(unit.written))]);
        unit.listed = true;
      }
      if (!listed) break binding;
    }
  for (const type of byId.values()) type.files.sort();
  settled = true;
  return api;
}
