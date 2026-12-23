/**
 * The file a written name of Swift leads to, in the order the compiler looks a name up, or why there is none (docs/languages/swift.md, "Which file a name leads to"). It answers with every file a name may lead to; which owner holds them is not its business.
 *
 * A file of another module is named only where the source says which: where two fit, the answer says so.
 */
import { swiftWritten, swiftWrittenParts, type SwiftFileFacts, type SwiftImport, type SwiftWritten } from './swift-facts.mjs';
import type { SwiftModule, SwiftModules } from './swift-modules-resolve.mjs';
import { makeSwiftTypes, type SwiftBound, type SwiftMemberAnswer, type SwiftType, type SwiftTypes, type SwiftWorld } from './swift-types-resolve.mjs';

export type SwiftAnswer = { files: string[] } | { ambiguous: string[] } | 'outside' | 'unfollowed';

export interface SwiftLookup {
  /** `written`, `form` and `within` are the `specifier`, `callForm` and `within` of a use in `file`. A form nobody here knows is `unfollowed`. */
  resolve(written: SwiftWritten, form: string, file: string, within: string): SwiftAnswer;
  /** How many records, imports, declarations and members were looked at: what the work of the lookup is counted in. */
  readonly steps: number;
}

/** The type parameters and associated types of the generic types and protocols of the standard library and of SwiftUI: an extension of one of them, or a type that inherits one, has these names without the repository saying so. */
const LIBRARY_PARAMETERS = new Set('Element Key Value Keys Values Wrapped Index Indices Iterator AsyncIterator SubSequence Bound Success Failure Body Content Label Output Input RawValue ID Stride Scalar Magnitude Words Root'.split(' '));

type Found =
  | { type: SwiftType }
  /** Members that are no types, in these files. */
  | { files: string[] }
  | { why: 'outside' | 'unfollowed' }
  | { why: 'ambiguous'; files: string[] };

const OUTSIDE: Found = { why: 'outside' };
const UNFOLLOWED: Found = { why: 'unfollowed' };

const sorted = (files: Iterable<string>): string[] => [...new Set(files)].sort();
const ambiguous = (files: Iterable<string>): Found => ({ why: 'ambiguous', files: sorted(files) });
const idOf = (module: SwiftModule): string => `${module.package}\u0002${module.folder}\u0002${module.name}`;
const isExported = (i: SwiftImport): boolean => i.attributes.includes('_exported');

/** How a name is asked: in an expression or in the place of a type, and whether for a use or for a supertype, an alias or an extended type. */
interface Asked { file: string; expression: boolean; use: boolean }

/** An import with the file that writes it. */
interface Imported { import: SwiftImport; from: string }

/** What the imports that count for a file open to it. */
interface Sight {
  /** The modules imported whole, and those they pass on. */
  whole: Map<string, SwiftModule>;
  /** Those of them one import names among several: a name found there is not told. */
  doubtful: Set<string>;
  /** Name → the modules an import of that name alone takes it from. */
  single: Map<string, (SwiftModule | 'outside' | 'unfollowed')[]>;
  seen: Map<string, 'public' | 'testable'>;
  /** An import names a target that is not known. */
  unfollowed: boolean;
}

export function makeSwiftLookup(records: ReadonlyMap<string, SwiftFileFacts | undefined>, modules: SwiftModules): SwiftLookup {
  let steps = 0;
  const byId = new Map<string, SwiftModule>();
  const moduleOf = (file: string): string | undefined => {
    const module = modules.moduleOf(file);
    if (module === undefined) return undefined;
    const id = idOf(module);
    byId.set(id, module);
    return id;
  };

  interface Grouped {
    /** Module, `''` for no target → the imports of its files. */
    imports: Map<string, Imported[]>;
    exported: Map<string, Imported[]>;
    /** The modules with a file whose record cannot be read. */
    unread: Set<string>;
  }
  let grouped: Grouped | undefined;
  const group = (): Grouped => {
    if (grouped !== undefined) return grouped;
    grouped = { imports: new Map(), exported: new Map(), unread: new Set() };
    for (const file of [...records.keys()].sort()) {
      steps++;
      const id = moduleOf(file) ?? '';
      const facts = records.get(file);
      if (facts === undefined) {
        grouped.unread.add(id);
        continue;
      }
      for (const one of facts.imports) {
        for (const into of isExported(one) ? [grouped.imports, grouped.exported] : [grouped.imports]) {
          let list = into.get(id);
          if (list === undefined) into.set(id, (list = []));
          list.push({ import: one, from: file });
        }
      }
    }
    return grouped;
  };

  const emptySight = (): Sight => ({ whole: new Map(), doubtful: new Set(), single: new Map(), seen: new Map(), unfollowed: false });

  /** Adds `imports` to `into`, and what the modules they open whole pass on. `file` is the one whose `@testable` counts. */
  const open = (into: Sight, imports: readonly Imported[], file: string | undefined, own: string | undefined): void => {
    const queue = [...imports];
    for (let i = 0; i < queue.length; i++) {
      steps++;
      const { import: one, from } = queue[i]!;
      const { names } = swiftWrittenParts(one.path);
      const single = one.kind !== undefined && names.length > 1;
      const named = modules.moduleNamed(names[0]!, from);
      const several = typeof named === 'object' && 'ambiguous' in named;
      const found: (SwiftModule | 'outside' | 'unfollowed')[] = typeof named === 'string' ? [named] : 'ambiguous' in named ? named.ambiguous : [named];
      if (single) {
        const name = names[names.length - 1]!;
        let list = into.single.get(name);
        if (list === undefined) into.single.set(name, (list = []));
        list.push(...found);
      }
      for (const module of found) {
        if (typeof module === 'string') {
          if (module === 'unfollowed' && !single) into.unfollowed = true;
          continue;
        }
        const id = idOf(module);
        byId.set(id, module);
        if (id === own) continue;
        if (from === file && one.attributes.includes('testable')) into.seen.set(id, 'testable');
        else if (!into.seen.has(id)) into.seen.set(id, 'public');
        if (single) continue;
        if (several) into.doubtful.add(id);
        if (!into.whole.has(id)) {
          into.whole.set(id, module);
          queue.push(...(group().exported.get(id) ?? []));
        }
      }
    }
  };

  /** What every file of a module, or every file of no target, is given by the `@_exported` imports among them. */
  const shared = new Map<string, Sight>();
  const sights = new Map<string, Sight>();
  const sightOf = (file: string): Sight => {
    let found = sights.get(file);
    if (found !== undefined) return found;
    const own = moduleOf(file);
    let base = shared.get(own ?? '');
    if (base === undefined) {
      shared.set(own ?? '', (base = emptySight()));
      open(base, group().exported.get(own ?? '') ?? [], undefined, own);
    }
    found = {
      whole: new Map(base.whole),
      doubtful: new Set(base.doubtful),
      single: new Map([...base.single].map(([name, list]) => [name, [...list]])),
      seen: new Map(base.seen),
      unfollowed: base.unfollowed,
    };
    open(found, (records.get(file)?.imports ?? []).map((one) => ({ import: one, from: file })), file, own);
    sights.set(file, found);
    return found;
  };

  /** Module → the modules its files load, to any depth. */
  const loaded = new Map<string, Set<string>>();
  const loadedBy = (own: string): Set<string> => {
    let found = loaded.get(own);
    if (found !== undefined) return found;
    found = new Set([own]);
    for (const id of found) {
      for (const { import: one, from } of group().imports.get(id) ?? []) {
        steps++;
        const named = modules.moduleNamed(swiftWrittenParts(one.path).names[0]!, from);
        if (typeof named === 'string') continue;
        for (const module of 'ambiguous' in named ? named.ambiguous : [named]) found.add(idOf(module));
      }
    }
    loaded.set(own, found);
    return found;
  };

  const world: SwiftWorld = {
    moduleOf,
    packageOf: (file) => modules.moduleOf(file)?.package,
    sight: (file, module) => sightOf(file).seen.get(module),
    loads: (file, module) => {
      const own = moduleOf(file);
      return own !== undefined && loadedBy(own).has(module);
    },
    bind: (written, file, within, types): SwiftBound => {
      const found = search(types, written, within, { file, expression: false, use: false });
      if ('type' in found) return { type: found.type };
      return 'why' in found ? found : { why: 'unfollowed' };
    },
  };

  /** The files of a module hold nothing the repository has: it may declare anything. */
  const isEmpty = (id: string): boolean => modules.filesOf(byId.get(id)!).length === 0;
  /** Whether something unread of a module may declare `name` at its top. */
  const unread = (types: SwiftTypes, id: string | undefined, name: string, file: string): boolean => group().unread.has(id ?? '') || types.unseen(id, name, file);

  const one = (types: readonly SwiftType[]): Found | undefined => {
    const each = new Map(types.map((type) => [type.id, type]));
    if (each.size === 0) return undefined;
    return each.size === 1 ? { type: types[0]! } : ambiguous([...each.values()].flatMap((type) => type.files));
  };

  /** What the answers of the levels of one step say together: a type, the end of the search, or nothing. */
  const merged = (answers: readonly SwiftMemberAnswer[], expression: boolean): Found | undefined => {
    const found = one(answers.flatMap((a) => (a.type === undefined ? [] : [a.type])));
    if (found !== undefined) return found;
    const several = answers.flatMap((a) => a.ambiguous ?? []);
    if (several.length > 0) return ambiguous(several);
    // A function, a variable or a member of a capitalised name gives no edge, and hides what is further out.
    if (expression && answers.some((a) => a.values.length > 0)) return UNFOLLOWED;
    return answers.some((a) => a.unfollowed) ? UNFOLLOWED : undefined;
  };

  /** The first name of a written one, by steps 1 to 5, or undefined when none of them answers. */
  function first(types: SwiftTypes, name: string, next: string | undefined, within: string, { file, expression }: Asked): Found | undefined {
    const own = moduleOf(file);
    const levels = types.around(file, within);
    for (const level of levels) {
      if (level.params.has(name)) return OUTSIDE;
      if (level.unfollowed) return UNFOLLOWED;
      const answers = level.library === undefined
        ? level.types.map((type) => types.member(type, name, file, { protocols: expression, values: expression }))
        : [types.library(level.library, name, file)];
      const found = merged(answers, expression);
      if (found !== undefined) return found;
      if (LIBRARY_PARAMETERS.has(name) && (level.library !== undefined || answers.some((a) => a.outside))) return OUTSIDE;
    }

    const top = types.top(own, name, file);
    if (top !== undefined) return own !== undefined || top.files.includes(file) ? { type: top } : UNFOLLOWED;
    if (expression && types.values(own, name, file).length > 0) return UNFOLLOWED;
    if (unread(types, own, name, file)) return UNFOLLOWED;

    const sight = sightOf(file);
    const single = sight.single.get(name);
    if (single !== undefined) {
      const hits: SwiftType[] = [];
      let outside = false;
      let unfollowed = false;
      for (const module of single) {
        if (typeof module === 'string') {
          if (module === 'outside') outside = true;
          else unfollowed = true;
          continue;
        }
        const id = idOf(module);
        const type = types.top(id, name, file);
        if (type !== undefined) hits.push(type);
        else if ((expression && types.values(id, name, file).length > 0) || unread(types, id, name, file)) unfollowed = true;
      }
      if (unfollowed || (outside && hits.length > 0)) return UNFOLLOWED;
      if (outside) return OUTSIDE;
      const found = one(hits);
      if (found !== undefined) return found;
    }

    const hits: { id: string; type: SwiftType }[] = [];
    let values = false;
    let hidden = false;
    let empty = sight.unfollowed;
    for (const id of sight.whole.keys()) {
      steps++;
      const type = types.top(id, name, file);
      if (type !== undefined) hits.push({ id, type });
      else if (expression && types.values(id, name, file).length > 0) values = true;
      else if (unread(types, id, name, file)) hidden = true;
      else if (isEmpty(id)) empty = true;
    }
    if (hidden || (values && hits.length > 0)) return UNFOLLOWED;
    if (hits.length > 0) {
      // In an expression the compiler tries each and keeps the one that has what follows.
      const fit = hits.length > 1 && expression && next !== undefined
        ? hits.filter(({ type }) => {
          const answer = types.member(type, next, file, { protocols: true, values: true });
          return answer.type !== undefined || answer.values.length > 0;
        })
        : hits;
      if (fit.length === 1 && !sight.doubtful.has(fit[0]!.id)) return { type: fit[0]!.type };
      return ambiguous(hits.flatMap(({ type }) => type.files));
    }
    if (values) return UNFOLLOWED;

    if (!expression) {
      for (const level of levels) {
        const found = merged(level.types.map((type) => types.member(type, name, file, { protocols: true, values: false })), false);
        if (found !== undefined) return found;
      }
    }
    return empty ? UNFOLLOWED : undefined;
  }

  /** The further names of a dotted one, each read in the type before it. */
  function follow(types: SwiftTypes, from: SwiftType, names: readonly string[], { file, expression, use }: Asked): Found {
    let type = from;
    for (const [at, name] of names.entries()) {
      const last = at === names.length - 1;
      const answer = types.member(type, name, file, { protocols: true, values: expression });
      if (answer.type !== undefined) {
        type = answer.type;
        continue;
      }
      if (answer.ambiguous !== undefined) return ambiguous(answer.ambiguous);
      // A function added to a type of a library is not told from the library's own of that name.
      const values = answer.outside ? answer.values.filter((v) => v.kind !== 'func') : answer.values;
      if (values.length > 0) return last ? { files: sorted(values.map((v) => v.file)) } : UNFOLLOWED;
      if (answer.values.length > 0 || answer.unfollowed) return UNFOLLOWED;
      // A member no file declares is the type's own. For what a supertype or an extension names, it is not the type.
      if (use && last) return { type };
      return answer.outside ? OUTSIDE : UNFOLLOWED;
    }
    return { type };
  }

  /** What the repository added to a type from outside, along a dotted name, or undefined when it added nothing on the way. */
  function added(types: SwiftTypes, names: readonly string[], asked: Asked): Found | undefined {
    for (let at = 1; at < names.length; at++) {
      const answer = types.library(swiftWritten(names.slice(0, at)), names[at]!, asked.file);
      if (answer.type !== undefined) return follow(types, answer.type, names.slice(at + 1), asked);
      if (answer.ambiguous !== undefined) return ambiguous(answer.ambiguous);
      if (asked.expression && answer.values.length > 0) {
        const values = answer.values.filter((v) => v.kind !== 'func');
        if (values.length === 0) return OUTSIDE;
        return at === names.length - 1 ? { files: sorted(values.map((v) => v.file)) } : UNFOLLOWED;
      }
      if (answer.unfollowed) return UNFOLLOWED;
    }
    return undefined;
  }

  /** `names` read at the top of one module and of those it passes on. */
  function inModule(types: SwiftTypes, module: SwiftModule, names: readonly string[], asked: Asked, declaration = false): Found {
    const passed = emptySight();
    const id = idOf(module);
    byId.set(id, module);
    open(passed, group().exported.get(id) ?? [], undefined, id);
    const name = names[0]!;
    let blocked = false;
    for (const at of [id, ...passed.whole.keys()]) {
      steps++;
      // `#externalMacro` names a module its file does not import, and a declaration it may not see: it is read as a file of that module sees it.
      const file = declaration ? (modules.filesOf(byId.get(at)!).find((f) => records.has(f)) ?? asked.file) : asked.file;
      const type = types.top(at, name, file);
      if (type !== undefined) return follow(types, type, names.slice(1), asked);
      const values = asked.expression || declaration ? types.values(at, name, file) : [];
      if (values.length > 0) return declaration && names.length === 1 ? { files: values } : UNFOLLOWED;
      if (unread(types, at, name, file) || isEmpty(at)) blocked = true;
    }
    return blocked ? UNFOLLOWED : OUTSIDE;
  }

  /** `inModule` for the module or modules an import of `name` would name. */
  function inNamed(types: SwiftTypes, named: ReturnType<SwiftModules['moduleNamed']>, names: readonly string[], asked: Asked, declaration = false): Found {
    if (named === 'outside') return OUTSIDE;
    if (named === 'unfollowed') return UNFOLLOWED;
    if (!('ambiguous' in named)) return inModule(types, named, names, asked, declaration);
    const files = named.ambiguous.flatMap((module) => {
      const found = inModule(types, module, names, asked, declaration);
      return 'type' in found ? found.type.files : 'files' in found ? found.files : [];
    });
    return files.length > 0 ? ambiguous(files) : UNFOLLOWED;
  }

  /** `Self.x`, read as if the name of the type around stood there. */
  function throughSelf(types: SwiftTypes, names: readonly string[], within: string, asked: Asked): Found {
    const level = types.around(asked.file, within)[0];
    if (level === undefined || names.length === 1) return OUTSIDE;
    if (level.unfollowed) return UNFOLLOWED;
    if (level.library !== undefined) return added(types, [...swiftWrittenParts(level.library).names, ...names.slice(1)], asked) ?? OUTSIDE;
    const each = level.types.map((type) => follow(types, type, names.slice(1), asked));
    const found = each.flatMap((f) => ('type' in f ? f.type.files : 'why' in f ? [] : f.files));
    if (each.length === 1) return each[0]!;
    return found.length > 0 ? { files: sorted(found) } : (each[0] ?? UNFOLLOWED);
  }

  function search(types: SwiftTypes, written: SwiftWritten, within: string, asked: Asked): Found {
    const { module, names } = swiftWrittenParts(written);
    const own = moduleOf(asked.file);
    const sees = (named: SwiftModule): boolean => idOf(named) === own || sightOf(asked.file).seen.has(idOf(named));
    if (module !== undefined) {
      const named = modules.moduleNamed(module, asked.file);
      return named === 'outside' ? (added(types, names, asked) ?? OUTSIDE) : inNamed(types, named, names, asked);
    }
    if (names[0] === 'Self') return throughSelf(types, names, within, asked);
    const head = first(types, names[0]!, names[1], within, asked);
    if (head !== undefined) return 'type' in head ? follow(types, head.type, names.slice(1), asked) : head;
    if (names.length === 1) return OUTSIDE;
    const named = modules.moduleNamed(names[0]!, asked.file);
    if (typeof named !== 'string' && ('ambiguous' in named ? named.ambiguous.some(sees) : sees(named))) return inNamed(types, named, names.slice(1), asked);
    return added(types, names, asked) ?? (named === 'unfollowed' ? UNFOLLOWED : OUTSIDE);
  }

  /** A macro, which no type hides. */
  function macro(types: SwiftTypes, written: SwiftWritten, file: string): Found {
    const parts = swiftWrittenParts(written);
    const name = parts.names[parts.names.length - 1]!;
    const module = parts.module ?? (parts.names.length > 1 ? parts.names[0] : undefined);
    const own = moduleOf(file);
    const sight = sightOf(file);
    let from: (string | undefined)[] = [own, ...sight.whole.keys()];
    if (module !== undefined) {
      const named = modules.moduleNamed(module, file);
      if (typeof named === 'string') return named === 'outside' ? OUTSIDE : UNFOLLOWED;
      from = ('ambiguous' in named ? named.ambiguous : [named]).map(idOf).filter((id) => id === own || sight.seen.has(id));
    }
    const hits: string[][] = [];
    let blocked = false;
    for (const id of from) {
      steps++;
      const files = types.macros(id, name, file);
      if (files.length > 0) {
        if (id === own) return own !== undefined || files.includes(file) ? { files: own === undefined ? [file] : files } : UNFOLLOWED;
        hits.push(files);
      } else if (unread(types, id, name, file)) blocked = true;
    }
    if (blocked) return UNFOLLOWED;
    if (hits.length === 1) return { files: hits[0]! };
    if (hits.length > 1) return ambiguous(hits.flat());
    return sight.unfollowed ? UNFOLLOWED : OUTSIDE;
  }

  const imported = (written: SwiftWritten, file: string): SwiftAnswer => {
    const named = modules.moduleNamed(swiftWrittenParts(written).names[0]!, file);
    if (typeof named === 'string') return named;
    const several = 'ambiguous' in named;
    const files = sorted((several ? named.ambiguous : [named]).flatMap((module) => [...modules.filesOf(module)]));
    if (files.length === 0) return 'unfollowed';
    return several ? { ambiguous: files } : { files };
  };

  let index: SwiftTypes | undefined;
  const types = (): SwiftTypes => (index ??= makeSwiftTypes(records, world));

  const answer = (found: Found, file: string): SwiftAnswer => {
    if ('type' in found) {
      const { module, files } = found.type;
      return { files: module === undefined && files.includes(file) ? [file] : [...files] };
    }
    if (!('why' in found)) return { files: [...found.files] };
    return found.why === 'ambiguous' ? { ambiguous: [...found.files] } : found.why;
  };

  return {
    resolve: (written, form, file, within) => {
      const asked = (expression: boolean): Asked => ({ file, expression, use: true });
      switch (form) {
        case 'swift-type':
        case 'swift-extended':
          return answer(search(types(), written, within, asked(false)), file);
        case 'swift-value':
          return answer(search(types(), written, within, asked(true)), file);
        case 'swift-attribute': {
          const type = search(types(), written, within, asked(false));
          return answer('why' in type && type.why === 'outside' ? macro(types(), written, file) : type, file);
        }
        case 'swift-macro':
          return answer(macro(types(), written, file), file);
        case 'swift-declaration': {
          const { module, names } = swiftWrittenParts(written);
          const path = module === undefined ? names : [module, ...names];
          if (path.length < 2) return 'unfollowed';
          return answer(inNamed(types(), modules.moduleNamed(path[0]!, file), path.slice(1), asked(false), true), file);
        }
        case 'swift-module':
          return imported(written, file);
        case 'swift-environment': {
          const { names } = swiftWrittenParts(written);
          const found = types().library('EnvironmentValues', names[names.length - 1]!, file);
          if (found.values.length > 0) return { files: sorted(found.values.map((v) => v.file)) };
          return found.unfollowed ? 'unfollowed' : 'outside';
        }
        default:
          return 'unfollowed';
      }
    },
    get steps() {
      return steps + (index?.steps ?? 0);
    },
  };
}
