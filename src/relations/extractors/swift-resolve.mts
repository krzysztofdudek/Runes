/**
 * The file a written name of Swift leads to, in the order the compiler looks a name up, or why there is none (docs/languages/swift.md, "Which file a name leads to"). It answers with every file a name may lead to; which owner holds them is not its business.
 *
 * A file of another module is named only where the source says which: where two fit, the answer says so.
 */
import { decodeSwiftFacts, swiftWritten, swiftWrittenParts, type SwiftFileFacts, type SwiftWritten } from './swift-facts.mjs';
import type { SwiftModule, SwiftModules } from './swift-modules-resolve.mjs';
import { makeSwiftTypes, type SwiftAround, type SwiftAsk, type SwiftBound, type SwiftMemberAnswer, type SwiftStranger, type SwiftType, type SwiftTypes, type SwiftValue, type SwiftWorld } from './swift-types-resolve.mjs';

export type SwiftAnswer = { files: string[] } | { ambiguous: string[] } | 'outside' | 'unfollowed';

export interface SwiftLookup {
  /** `written`, `form` and `within` are the `specifier`, `callForm` and `within` of a use in `file`. A form nobody here knows is `unfollowed`. */
  resolve(written: SwiftWritten, form: string, file: string, within: string): SwiftAnswer;
  /** How many records, imports, declarations and members were looked at: what the work of the lookup is counted in. */
  readonly steps: number;
}

/** The type parameters and associated types of the generic types and protocols of the standard library and of SwiftUI: an extension of one of them, or a type that inherits one, has these names without the repository saying so. */
const LIBRARY_PARAMETERS = new Set('Element Key Value Keys Values Wrapped Index Indices Iterator AsyncIterator SubSequence Bound Success Failure Body Content Label Output Input RawValue ID Stride Scalar Magnitude Words Root'.split(' '));

const COLLECTION = 'Element Index IndexDistance Indices Iterator SubSequence';
const INTEGER = 'IntegerLiteralType Magnitude Stride Words';
const STYLE = 'Configuration Body';
const CHARACTERS = 'ExtendedGraphemeClusterLiteralType UnicodeScalarLiteralType';

/**
 * For the protocols a project names most: the names of types each brings, those of what it inherits included. A protocol here that lacks a name hides no type of the repository; anything else from outside may hold every name of `LIBRARY_PARAMETERS`.
 *
 * `''` is the standard library and Concurrency, read with `swift symbolgraph-extract` of Swift 6.4.4 on Linux, as Foundation is. SwiftUI and Combine have no Linux build: theirs are from developer.apple.com.
 */
const LIBRARY_PROTOCOLS: ReadonlyArray<readonly [module: string, ...rows: (readonly [names: string, brings: string])[]]> = [
  ['',
    ['Any AnyObject AdditiveArithmetic BitwiseCopyable CodingKey CodingKeyRepresentable Comparable Copyable Codable Decodable Encodable Decoder Encoder Equatable Error Hashable Sendable CustomStringConvertible CustomDebugStringConvertible CustomReflectable LosslessStringConvertible ExpressibleByNilLiteral RandomNumberGenerator SingleValueDecodingContainer SingleValueEncodingContainer UnkeyedDecodingContainer UnkeyedEncodingContainer TextOutputStream TextOutputStreamable Actor Executor SerialExecutor TaskExecutor', ''],
    ['Sequence', 'Element Iterator'],
    ['IteratorProtocol', 'Element'],
    ['Collection BidirectionalCollection MutableCollection RandomAccessCollection RangeReplaceableCollection', COLLECTION],
    ['LazySequenceProtocol', 'Element Elements Iterator'],
    ['LazyCollectionProtocol', `${COLLECTION} Elements`],
    ['StringProtocol', `${COLLECTION} ${CHARACTERS} StringInterpolation StringLiteralType UTF16View UTF8View UnicodeScalarView`],
    ['SetAlgebra', 'ArrayLiteralElement Element'],
    ['OptionSet', 'ArrayLiteralElement Element RawValue'],
    ['CaseIterable', 'AllCases'],
    ['Identifiable', 'ID'],
    ['RawRepresentable', 'RawValue'],
    ['RangeExpression', 'Bound'],
    ['Strideable', 'Stride'],
    ['Numeric SignedNumeric', 'IntegerLiteralType Magnitude'],
    ['BinaryInteger FixedWidthInteger SignedInteger UnsignedInteger', INTEGER],
    ['FloatingPoint', 'Exponent IntegerLiteralType Magnitude Stride'],
    ['BinaryFloatingPoint', 'Exponent FloatLiteralType IntegerLiteralType Magnitude RawExponent RawSignificand Stride'],
    ['KeyedDecodingContainerProtocol KeyedEncodingContainerProtocol', 'Key'],
    ['ExpressibleByArrayLiteral', 'ArrayLiteralElement'],
    ['ExpressibleByBooleanLiteral', 'BooleanLiteralType'],
    ['ExpressibleByDictionaryLiteral', 'Key Value'],
    ['ExpressibleByFloatLiteral', 'FloatLiteralType'],
    ['ExpressibleByIntegerLiteral', 'IntegerLiteralType'],
    ['ExpressibleByUnicodeScalarLiteral', 'UnicodeScalarLiteralType'],
    ['ExpressibleByExtendedGraphemeClusterLiteral', CHARACTERS],
    ['ExpressibleByStringLiteral', `${CHARACTERS} StringLiteralType`],
    ['ExpressibleByStringInterpolation', `${CHARACTERS} StringInterpolation StringLiteralType`],
    ['AsyncSequence', 'AsyncIterator Element Failure'],
    ['AsyncIteratorProtocol', 'Element Failure'],
    ['Clock', 'Duration Instant'],
    ['InstantProtocol', 'Duration'],
    ['GlobalActor', 'ActorType'],
  ],
  ['Foundation',
    ['LocalizedError CustomNSError RecoverableError NSObject NSObjectProtocol NSCoding NSSecureCoding NSCopying NSMutableCopying NSLocking NSCacheDelegate StreamDelegate FileManagerDelegate URLSessionDelegate URLSessionTaskDelegate URLSessionDataDelegate URLSessionDownloadDelegate', ''],
    ['FormatStyle', 'FormatInput FormatOutput'],
    ['ParseableFormatStyle', 'FormatInput FormatOutput Strategy'],
    ['ParseStrategy', 'ParseInput ParseOutput'],
    ['SortComparator', 'Compared'],
    ['DataProtocol MutableDataProtocol', `${COLLECTION} Regions`],
  ],
  ['Combine',
    ['Cancellable Subscription CustomCombineIdentifierConvertible', ''],
    ['Publisher Subject ConnectablePublisher', 'Output Failure'],
    ['Subscriber', 'Input Failure'],
    ['ObservableObject', 'ObjectWillChangePublisher'],
    ['Scheduler', 'SchedulerTimeType SchedulerOptions'],
    ['TopLevelDecoder', 'Input'],
    ['TopLevelEncoder', 'Output'],
  ],
  ['SwiftUI',
    ['DynamicProperty DropDelegate', ''],
    ['View App Scene ToolbarContent Commands', 'Body'],
    ['ViewModifier Transition', 'Body Content'],
    ['Shape', 'AnimatableData Body'],
    ['InsettableShape', 'AnimatableData Body InsetShape'],
    ['Animatable', 'AnimatableData'],
    ['Layout', 'AnimatableData Cache Subviews'],
    ['ShapeStyle', 'Resolved'],
    ['Gesture', 'Body Value'],
    ['PreviewProvider', 'Previews'],
    ['PreferenceKey EnvironmentKey FocusedValueKey', 'Value'],
    ['ButtonStyle PrimitiveButtonStyle ToggleStyle LabelStyle ProgressViewStyle GaugeStyle TableStyle', STYLE],
    ['UIViewRepresentable', 'Body Context Coordinator LayoutOptions UIViewType'],
    ['UIViewControllerRepresentable', 'Body Context Coordinator LayoutOptions UIViewControllerType'],
    ['NSViewRepresentable', 'Body Context Coordinator LayoutOptions NSViewType'],
    ['NSViewControllerRepresentable', 'Body Context Coordinator LayoutOptions NSViewControllerType'],
  ],
  ['Observation', ['Observable', '']],
];

/** The imports, one of which a file needs before a name of the table is taken for that module's. */
const IMPORTED_BY: Record<string, readonly string[]> = {
  Foundation: ['Foundation', 'FoundationEssentials', 'FoundationNetworking', 'SwiftUI', 'UIKit', 'AppKit'],
  Combine: ['Combine', 'SwiftUI'],
  SwiftUI: ['SwiftUI'],
  Observation: ['Observation', 'SwiftUI'],
};

const BROUGHT = new Map(LIBRARY_PROTOCOLS.flatMap(([module, ...rows]) => rows.flatMap(([names, brings]) => names.split(' ').map((name) => [name, { module, brings: new Set(brings.split(' ')) }] as const))));
/** A raw value type, which only an `enum` can name after its colon: it brings `RawValue` and nothing of its own. */
const RAW_TYPES = new Set('String Character Int Int8 Int16 Int32 Int64 UInt UInt8 UInt16 UInt32 UInt64 Float Double'.split(' '));
/** Every name a type from outside may be found to hide. */
const HIDDEN_NAMES = new Set([...LIBRARY_PARAMETERS, ...[...BROUGHT.values()].flatMap(({ brings }) => [...brings])]);

type Found =
  | { type: SwiftType }
  /** Members that are no types, in these files. */
  | { files: string[] }
  | { why: 'outside' | 'unfollowed' }
  | { why: 'ambiguous'; files: string[] };

const OUTSIDE: Found = { why: 'outside' };
const UNFOLLOWED: Found = { why: 'unfollowed' };
/** `outside`, for a type from outside an import names: what the repository added to it is still to be asked. */
const IMPORTED: Found = { why: 'outside' };

const sorted = (files: Iterable<string>): string[] => [...new Set(files)].sort();
const ambiguous = (files: Iterable<string>): Found => ({ why: 'ambiguous', files: sorted(files) });
const idOf = (module: SwiftModule): string => `${module.package}\u0002${module.folder}\u0002${module.name}`;

/** How a name is asked: in an expression or in the place of a type, and whether for a use or for a supertype, an alias or an extended type. */
interface Asked { file: string; expression: boolean; use: boolean; keyPath?: boolean }

/** Where an import leads: modules of the repository, two or more when one of several has its name. */
interface Edge {
  to: readonly string[] | 'outside' | 'unfollowed';
  /** The one name it takes, for `import struct M.T`. */
  only?: string;
  testable: boolean;
}

/** What the imports that count for a file open to it. */
interface Sight {
  /** The modules imported whole, and those they pass on. */
  whole: Set<string>;
  seen: Map<string, 'public' | 'testable'>;
  /** An import names a target that is not known. */
  unfollowed: boolean;
}

/** What a name meets in imported modules, by imports of the name alone or by those of whole modules. */
interface Met {
  /** By module: its type of the name, and whether every import that leads there names one of several modules. */
  hits: Map<string, { type: SwiftType; doubtful: boolean }>;
  /** The files that declare a function or a variable of the name. */
  values: string[];
  outside: boolean;
  /** Something unread may declare it. */
  hidden: boolean;
  /** A module with no file in the repository, or an import of a target that is not known. */
  empty: boolean;
}

/** The lookup over the records as the files state them: `value` is the text of a record, `files` those that wrote it. A record that cannot be read, and a file that states two, leave the file unknown. */
export function makeSwiftRecordLookup(written: ReadonlyArray<{ value: string; files: readonly string[] }>, modules: SwiftModules): SwiftLookup {
  const records = new Map<string, SwiftFileFacts | undefined>();
  for (const { value, files } of written) {
    const facts = decodeSwiftFacts(value);
    for (const file of files) records.set(file, records.has(file) ? undefined : facts);
  }
  return makeSwiftLookup(records, modules);
}

export function makeSwiftLookup(records: ReadonlyMap<string, SwiftFileFacts | undefined>, modules: SwiftModules): SwiftLookup {
  let steps = 0;
  const byId = new Map<string, SwiftModule>();
  const known = (module: SwiftModule): string => {
    const id = idOf(module);
    byId.set(id, module);
    return id;
  };
  const moduleOf = (file: string): string | undefined => {
    const module = modules.moduleOf(file);
    if (module === undefined) return undefined;
    return known(module);
  };

  /** The imports of a file. */
  const edgesOf = (file: string): Edge[] => (records.get(file)?.imports ?? []).map((one) => {
    steps++;
    const { names } = swiftWrittenParts(one.path);
    const named = modules.moduleNamed(names[0]!, file);
    const edge: Edge = { to: typeof named === 'string' ? named : ('ambiguous' in named ? named.ambiguous : [named]).map(known), testable: one.attributes.includes('testable') };
    if (one.kind !== undefined && names.length > 1) edge.only = names[names.length - 1]!;
    return edge;
  });

  interface Grouped {
    /** Module, `''` for no target → the modules its files import. */
    imports: Map<string, Set<string>>;
    /** The same → its `@_exported` imports, each once. */
    exported: Map<string, Edge[]>;
    /** The modules with a file whose record cannot be read. */
    unread: Set<string>;
  }
  let grouped: Grouped | undefined;
  const group = (): Grouped => {
    if (grouped !== undefined) return grouped;
    grouped = { imports: new Map(), exported: new Map(), unread: new Set() };
    const met = new Set<string>();
    for (const file of [...records.keys()].sort()) {
      steps++;
      const id = moduleOf(file) ?? '';
      const facts = records.get(file);
      if (facts === undefined) {
        grouped.unread.add(id);
        continue;
      }
      for (const [at, edge] of edgesOf(file).entries()) {
        if (typeof edge.to !== 'string') {
          const into = grouped.imports.get(id) ?? new Set();
          for (const module of edge.to) into.add(module);
          grouped.imports.set(id, into);
        }
        if (!facts.imports[at]!.attributes.includes('_exported')) continue;
        const key = JSON.stringify([id, edge.to, edge.only]);
        if (met.has(key)) continue;
        met.add(key);
        const list = grouped.exported.get(id);
        // `@testable` counts in its own file alone.
        const passed = { ...edge, testable: false };
        if (list === undefined) grouped.exported.set(id, [passed]);
        else list.push(passed);
      }
    }
    return grouped;
  };
  const exportedBy = (id: string): readonly Edge[] => group().exported.get(id) ?? [];

  const kept = new Map<string, Edge[]>();
  /** The imports that count for a file: its own, and the `@_exported` ones of its module, or of every file of no target. */
  const importsOf = (file: string): readonly Edge[] => {
    let found = kept.get(file);
    if (found === undefined) kept.set(file, (found = [...exportedBy(moduleOf(file) ?? ''), ...edgesOf(file)]));
    return found;
  };

  const sights = new Map<string, Sight>();
  const sightOf = (file: string): Sight => {
    let found = sights.get(file);
    if (found !== undefined) return found;
    found = { whole: new Set(), seen: new Map(), unfollowed: false };
    const queue = importsOf(file).map((edge) => ({ edge, alone: edge.only !== undefined }));
    const met = new Set<string>();
    for (const { edge, alone } of queue) {
      steps++;
      if (typeof edge.to === 'string') {
        if (edge.to === 'unfollowed' && !alone) found.unfollowed = true;
        continue;
      }
      for (const id of edge.to) {
        if (edge.testable) found.seen.set(id, 'testable');
        else if (!found.seen.has(id)) found.seen.set(id, 'public');
        const key = `${alone ? 1 : 0}${id}`;
        if (met.has(key)) continue;
        met.add(key);
        if (!alone) found.whole.add(id);
        for (const next of exportedBy(id)) queue.push({ edge: next, alone: alone || next.only !== undefined });
      }
    }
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
      for (const module of group().imports.get(id) ?? []) {
        steps++;
        found.add(module);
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

  const holds = (a: SwiftMemberAnswer): boolean => a.type !== undefined || a.ambiguous !== undefined || a.values.length > 0 || a.unfollowed === true;

  /**
   * The answers that count for `name` at one level. Where an extension says what `Self` must be, the extended type and the protocols are asked together, and an associated type of any of them comes before an alias. A class it must be comes before them all for a bare name; for a name of `Self` it comes after an associated type, and beside an alias it is not told.
   */
  const answersAt = (types: SwiftTypes, level: SwiftAround, name: string, file: string, ask: SwiftAsk, ofSelf: boolean): readonly SwiftMemberAnswer[] => {
    const { self } = level;
    const own = level.library === undefined ? level.types.map((type) => types.member(type, name, file, ask)) : [types.library(level.library, name, file, ask.on)];
    if (self === undefined) return own;
    const inClasses = self.types.filter((type) => type.kind !== 'protocol').map((type) => types.member(type, name, file, { ...ask, protocols: false }));
    if (!ofSelf && inClasses.some(holds)) return inClasses;
    const all = [...own, ...self.types.map((type) => types.member(type, name, file, ask)), ...self.library.map((written) => types.library(written, name, file, ask.on))];
    const associated = all.filter((a) => a.type?.kind === 'associatedtype');
    const several = all.filter((a) => a.ambiguous !== undefined);
    return associated.length > 0 ? associated : several.length > 0 ? several : all;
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
  const merged = (answers: readonly SwiftMemberAnswer[], expression: boolean, valuesGive: (values: readonly SwiftValue[]) => Found = () => UNFOLLOWED): Found | undefined => {
    const found = one(answers.flatMap((a) => (a.type === undefined ? [] : [a.type])));
    if (found !== undefined) return found;
    const several = answers.flatMap((a) => a.ambiguous ?? []);
    if (several.length > 0) return ambiguous(several);
    // A function, a variable or a member of a capitalised name gives no edge, and hides what is further out.
    if (expression && answers.some((a) => a.values.length > 0)) return answers.some((a) => a.unfollowed) ? UNFOLLOWED : valuesGive(answers.flatMap((a) => a.values));
    return answers.some((a) => a.unfollowed) ? UNFOLLOWED : undefined;
  };

  /** `name` in the modules `edges` open and in those they pass on. A module that declares it hides what it passes on. `alone` is undefined when no import of the name alone counts. */
  function meet(types: SwiftTypes, edges: readonly Edge[], name: string, file: string, seenAs: (module: string) => string = () => file): { alone: Met | undefined; whole: Met } {
    const nothing = (): Met => ({ hits: new Map(), values: [], outside: false, hidden: false, empty: false });
    const met: { alone: Met | undefined; whole: Met } = { alone: undefined, whole: nothing() };
    const queue = edges.map((edge) => ({ edge, alone: false, doubtful: false, veiled: false }));
    const asked = new Set<string>();
    for (const { edge, ...from } of queue) {
      steps++;
      if (edge.only !== undefined && edge.only !== name) continue;
      const alone = from.alone || edge.only !== undefined;
      const into = alone ? (met.alone ??= nothing()) : met.whole;
      // A module on the way may declare the name itself.
      if (from.veiled) into.hidden = true;
      if (typeof edge.to === 'string') {
        if (edge.to === 'unfollowed') into.empty = true;
        else if (edge.only !== undefined) into.outside = true;
        continue;
      }
      const doubtful = from.doubtful || edge.to.length > 1;
      for (const id of edge.to) {
        const key = JSON.stringify([id, alone, doubtful]);
        if (asked.has(key)) continue;
        asked.add(key);
        steps++;
        const type = types.top(id, name, seenAs(id));
        if (type !== undefined) {
          into.hits.set(id, { type, doubtful: doubtful && into.hits.get(id)?.doubtful !== false });
          continue;
        }
        into.values.push(...types.values(id, name, seenAs(id)));
        const veiled = unread(types, id, name, file);
        if (veiled) into.hidden = true;
        else if (isEmpty(id)) into.empty = true;
        for (const next of exportedBy(id)) queue.push({ edge: next, alone, doubtful, veiled });
      }
    }
    return met;
  }

  /** Of several modules that give one type under one name, the type itself or an alias of it, the one `file` imports first: the compiler takes that one. The order in which other modules pass a name on is not told, so without an import of the file's own all stay. */
  function firstImported(types: SwiftTypes, hits: Met['hits'], file: string, alone: boolean): { type: SwiftType; doubtful: boolean }[] {
    const all = [...hits.values()];
    if (all.length < 2) return all;
    const stands = all.map(({ type }) => types.deref(type));
    const itself = stands[0]!.types[0]?.id;
    const same = itself !== undefined && stands.every((s) => s.types.length === 1 && s.types[0]!.id === itself && s.library.length === 0 && !s.outside && !s.unfollowed && s.ambiguous === undefined);
    const first = same ? edgesOf(file).find((edge) => typeof edge.to !== 'string' && edge.only === (alone ? all[0]!.type.name : undefined) && edge.to.some((id) => hits.has(id))) : undefined;
    return first !== undefined && first.to.length === 1 ? [hits.get(first.to[0]!)!] : all;
  }

  /** The one of what was met that the compiler takes, or undefined when nothing was. `ownImports`: it was met through the imports of `file`. */
  function chosen(types: SwiftTypes, { alone, whole }: { alone: Met | undefined; whole: Met }, next: string | undefined, { file, expression, keyPath }: { file: string; expression: boolean; keyPath?: boolean | undefined }, ownImports: boolean): Found | undefined {
    for (const met of alone === undefined ? [whole] : [alone, whole]) {
      const hits = ownImports ? firstImported(types, met.hits, file, met === alone) : [...met.hits.values()];
      const values = expression && met.values.length > 0;
      if (met.hidden || values || (met.outside && hits.length > 0)) return UNFOLLOWED;
      if (met.outside) return IMPORTED;
      if (hits.length > 0) {
        // In an expression the compiler tries each and keeps the one that has what follows.
        const fit = hits.length > 1 && expression && next !== undefined
          ? hits.filter(({ type }) => {
            const answer = types.member(type, next, file, { protocols: true, values: true, on: keyPath ? 'value' : 'type' });
            return answer.type !== undefined || answer.values.length > 0;
          })
          : hits;
        return fit.length === 1 && (met === alone || !fit[0]!.doubtful) ? { type: fit[0]!.type } : ambiguous(hits.flatMap(({ type }) => type.files));
      }
      // An import of one name says that the name is there, though no file shows it.
      if (met === alone && met.values.length === 0) return met.empty ? UNFOLLOWED : IMPORTED;
    }
    return undefined;
  }

  /** Whether the type from outside `file` writes as `written` may hold a type `name`. `raw`: it stands after a colon, where a raw value type may stand. */
  const hides = ({ written, file }: SwiftStranger, name: string, raw: boolean): boolean => {
    const unknown = LIBRARY_PARAMETERS.has(name);
    if (written === '') return unknown;
    const { module, names } = swiftWrittenParts(written);
    const path = module === undefined ? names : [module, ...names];
    const bare = path[path.length - 1]!;
    const qualified = path.length === 2 ? (path[0] === 'Swift' || path[0] === '_Concurrency' ? '' : path[0]) : undefined;
    if (path.length > 2) return unknown;
    if (raw && (qualified === undefined || qualified === '') && RAW_TYPES.has(bare)) return name === 'RawValue';
    const known = BROUGHT.get(bare);
    if (known === undefined || (qualified !== undefined && qualified !== known.module)) return unknown;
    if (known.module !== '' && !records.get(file)?.imports.some((i) => IMPORTED_BY[known.module]!.includes(swiftWrittenParts(i.path).names[0]!))) return unknown;
    return known.brings.has(name);
  };
  const hiddenBy = (of: { outside?: true; strangers?: SwiftStranger[] }, name: string, file: string): boolean => of.outside === true && (of.strangers ?? [{ written: '', file }]).some((stranger) => hides(stranger, name, true));

  /** The first name of a written one, by steps 1 to 5, or undefined when none of them answers. */
  function first(types: SwiftTypes, name: string, next: string | undefined, within: string, { file, expression, keyPath }: Asked): Found | undefined {
    const own = moduleOf(file);
    const levels = types.around(file, within);
    /** A name that values of the file itself answer is the file's own, as a type of it is, and so is a member of such a value. A function has no member, so the compiler looks past it for a type of the name. */
    const ownValue = (declared: readonly SwiftValue[]): Found => {
      const counted = own === undefined ? declared.filter((v) => v.file === file) : declared;
      return counted.length > 0 && counted.every((v) => v.file === file && (next === undefined || v.kind !== 'func')) ? { files: [file] } : UNFOLLOWED;
    };
    /** A supertype from outside may declare it. */
    let shadowed = false;
    const answer = (): Found | undefined => {
      for (const level of levels) {
        if (level.params.has(name)) return OUTSIDE;
        if (level.unfollowed) return UNFOLLOWED;
        const answers = answersAt(types, level, name, file, { protocols: expression, values: expression }, false);
        const found = merged(answers, expression, ownValue);
        const parameter = HIDDEN_NAMES.has(name);
        const extended = parameter && level.library !== undefined && hides({ written: level.library, file }, name, false);
        // The library's own type of the name may come before the one of a type `Self` must be.
        // A value of the file does not settle it where what `Self` must be may hold a type of the name.
        if (found !== undefined) return (extended && level.self !== undefined) || ('files' in found && level.self?.unfollowed) ? UNFOLLOWED : found;
        if (level.self?.unfollowed) return UNFOLLOWED;
        if (extended) return OUTSIDE;
        if (parameter) shadowed ||= [level.self ?? {}, ...answers].some((of) => hiddenBy(of, name, file));
      }

      const top = types.top(own, name, file);
      if (top !== undefined) return own !== undefined || top.files.includes(file) ? { type: top } : UNFOLLOWED;
      const values = expression ? (['value', 'func'] as const).flatMap((kind) => types.values(own, name, file, kind).map((declaredIn) => ({ file: declaredIn, kind }))) : [];
      if (values.length > 0) return ownValue(values);
      if (unread(types, own, name, file)) return UNFOLLOWED;

      const met = meet(types, importsOf(file), name, file);
      const found = chosen(types, met, next, { file, expression, keyPath }, true);
      if (found !== undefined) return found;

      if (!expression) {
        for (const level of levels) {
          const last = merged([...level.types, ...(level.self?.types ?? [])].map((type) => types.member(type, name, file, { protocols: true, values: false })), false);
          if (last !== undefined) return last;
        }
      }
      return met.whole.empty ? UNFOLLOWED : undefined;
    };
    const found = answer();
    if (!shadowed) return found;
    // Where the repository has a type of the name too, the source does not say which of the two it is.
    return found === undefined || found === OUTSIDE || found === IMPORTED ? OUTSIDE : UNFOLLOWED;
  }

  /** The further names of a dotted one, each read in the type before it. */
  function follow(types: SwiftTypes, from: SwiftType, names: readonly string[], { file, expression, use, keyPath }: Asked): Found {
    let type = from;
    for (const [at, name] of names.entries()) {
      const last = at === names.length - 1;
      const answer = types.member(type, name, file, { protocols: true, values: expression, on: keyPath ? 'value' : 'type' });
      if (answer.type !== undefined) {
        type = answer.type;
        continue;
      }
      if (answer.ambiguous !== undefined) return ambiguous(answer.ambiguous);
      // A function added to a type of a library is not told from the library's own of that name.
      const values = answer.outside ? answer.values.filter((v) => v.kind !== 'func') : answer.values;
      if (values.length > 0) return last ? { files: sorted(values.map((v) => v.file)) } : UNFOLLOWED;
      if (answer.values.length > 0 || answer.unfollowed) return UNFOLLOWED;
      // An extension in a damaged file may declare it.
      if ([type.module, moduleOf(file)].some((id) => unread(types, id, name, file))) return UNFOLLOWED;
      // A member no file declares is the type's own. For what a supertype or an extension names, it is not the type.
      if (use && last) return { type };
      return answer.outside ? OUTSIDE : UNFOLLOWED;
    }
    return { type };
  }

  /** What the repository added to a type from outside, along a dotted name, or undefined when it added nothing on the way. */
  function added(types: SwiftTypes, names: readonly string[], asked: Asked): Found | undefined {
    for (let at = 1; at < names.length; at++) {
      const answer = types.library(swiftWritten(names.slice(0, at)), names[at]!, asked.file, asked.keyPath ? 'value' : 'type');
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
    // `#externalMacro` names a module its file does not import, and a declaration it may not see: it is read as a file of that module sees it.
    const seenAs = (id: string): string => (declaration ? modules.filesOf(byId.get(id)!).find((f) => records.has(f)) : undefined) ?? asked.file;
    const met = meet(types, [{ to: [known(module)], testable: false }], names[0]!, asked.file, seenAs);
    const expression = asked.expression || declaration;
    const values = [...met.whole.values, ...(met.alone?.values ?? [])];
    if (declaration && names.length === 1 && values.length > 0) return { files: sorted(values) };
    const found = chosen(types, met, names[1], { file: asked.file, expression, keyPath: asked.keyPath }, false);
    if (found !== undefined && found !== IMPORTED) return 'type' in found ? follow(types, found.type, names.slice(1), asked) : found;
    return met.whole.empty ? UNFOLLOWED : (added(types, names, asked) ?? OUTSIDE);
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
    const { self } = level;
    if (self !== undefined) {
      const answers = answersAt(types, level, names[1]!, asked.file, { protocols: true, values: asked.expression, on: asked.keyPath ? 'value' : 'type' }, true);
      const found = merged(answers, false);
      if (found !== undefined) return 'type' in found ? follow(types, found.type, names.slice(2), asked) : found;
      const values = answers.flatMap((a) => a.values);
      if (values.length > 0) return names.length === 2 ? { files: sorted(values.map((v) => v.file)) } : UNFOLLOWED;
      if (self.unfollowed) return UNFOLLOWED;
    }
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
    if (head === IMPORTED) return added(types, names, asked) ?? OUTSIDE;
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
    let from: (string | undefined)[] = [own, ...sight.whole];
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
        // `\Order.total` names a member of a value.
        case 'swift-key-path':
          return answer(search(types(), written, within, { ...asked(true), keyPath: true }), file);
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
          const [root, name] = names.length > 1 ? [names[0]!, names[1]!] : ['EnvironmentValues', names[0]!];
          const found = types().library(root, name, file, 'value');
          if (found.values.length > 0) return { files: sorted(found.values.map((v) => v.file)) };
          if (found.unfollowed) return 'unfollowed';
          // A project may have an environment of its own, as SwiftUI's is written.
          const own = first(types(), root, name, '', { ...asked(true), keyPath: true });
          return own !== undefined && 'type' in own ? answer(follow(types(), own.type, [name], { ...asked(true), keyPath: true }), file) : 'outside';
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
