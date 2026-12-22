/**
 * What one Swift file states, as the text of one key: `declarations()` writes `file\t<record>` and the resolver reads it back (docs/architecture.md, "Swift"). The one place that knows the text.
 *
 * A written name (`SwiftWritten`) is what a file writes where it names a type: the segments joined by `.`, after `<module>::` where the file writes a module selector. A key is where a declaration stands: segments joined by `+`, the outermost first. A segment is a type's name, `extension <written name>`, or `local <line>` for what is declared in a function. A name is written without backticks and may hold any character Swift allows in one, so `+`, `.`, `:` and the space are written after a backslash, which no Swift name can hold.
 */

export type SwiftKind = 'struct' | 'class' | 'enum' | 'actor' | 'protocol' | 'typealias' | 'associatedtype' | 'macro' | 'func' | 'value';
/** Who sees a declaration: the file (`private`, `fileprivate`), the module, the package, everyone who imports the module. The reader writes the access that holds, with what an extension, a protocol or an `enum` gives. */
export type SwiftAccess = 'private' | 'internal' | 'package' | 'public';
export type SwiftMemberKind = 'value' | 'func' | 'case';
export type SwiftWritten = string;

/** A member that is no type: a property or `static let` (`value`), a method (`func`), an `enum` case. */
export interface SwiftMember { name: string; kind: SwiftMemberKind; access: SwiftAccess }

export interface SwiftDeclaration {
  key: string;
  kind: SwiftKind;
  access: SwiftAccess;
  /** What a `typealias` stands for, each part of `A & B` by itself; empty for any other kind, and for an alias of no written name. */
  alias: SwiftWritten[];
  supers: SwiftWritten[];
  /** The names of its type parameters. */
  params: string[];
  members: SwiftMember[];
  /** Names its body may declare unseen, where the body has an error. */
  unseen: string[];
}

/** One `extension`: the types declared in it are declarations of the file, under the segment `extension <name>`. */
export interface SwiftExtension {
  name: SwiftWritten;
  supers: SwiftWritten[];
  members: SwiftMember[];
  unseen: string[];
}

export type SwiftImportKind = 'struct' | 'class' | 'enum' | 'protocol' | 'typealias' | 'func' | 'let' | 'var';

/** `import path`, or `import <kind> path`. `attributes` without `@` (`testable`, `_exported`). */
export interface SwiftImport { path: SwiftWritten; kind?: SwiftImportKind; attributes: string[] }

export interface SwiftFileFacts {
  /** The file has an `ERROR` or a missing token. */
  damaged: boolean;
  /** Names it may declare unseen at its top. */
  unseen: string[];
  imports: SwiftImport[];
  declarations: SwiftDeclaration[];
  extensions: SwiftExtension[];
}

const escapeName = (name: string): string => name.replace(/[+.: ]/g, '\\$&');
const unescapeName = (text: string): string => text.replace(/\\(.)/gsu, '$1');

/** `text` cut at each `separator` no backslash stands before, the backslashes kept. */
function cut(text: string, separator: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text.startsWith(separator, i)) {
      out.push(text.slice(from, i));
      i += separator.length - 1;
      from = i + 1;
    }
  }
  out.push(text.slice(from));
  return out;
}

export function swiftWritten(names: readonly string[], module?: string): SwiftWritten {
  const dotted = names.map(escapeName).join('.');
  return module === undefined ? dotted : `${escapeName(module)}::${dotted}`;
}

export function swiftWrittenParts(written: SwiftWritten): { module?: string; names: string[] } {
  const parts = cut(written, '::');
  const names = cut(parts[parts.length - 1]!, '.').map(unescapeName);
  return parts.length === 1 ? { names } : { module: unescapeName(parts[0]!), names };
}

export type SwiftSegment = string | { extension: SwiftWritten } | { local: number };

export function swiftKey(segments: readonly SwiftSegment[]): string {
  return segments.map((s) => (typeof s === 'string' ? escapeName(s) : 'local' in s ? `local ${s.local}` : `extension ${s.extension}`)).join('+');
}

export function swiftKeySegments(key: string): SwiftSegment[] {
  return cut(key, '+').map((s): SwiftSegment => {
    if (s.startsWith('extension ')) return { extension: s.slice('extension '.length) };
    if (s.startsWith('local ')) return { local: Number(s.slice('local '.length)) };
    return unescapeName(s);
  });
}

const VERSION = 1;
const KINDS = 'sceaptymfv';
const KIND_NAMES: readonly SwiftKind[] = ['struct', 'class', 'enum', 'actor', 'protocol', 'typealias', 'associatedtype', 'macro', 'func', 'value'];
const ACCESS = 'ikup';
const ACCESS_NAMES: readonly SwiftAccess[] = ['internal', 'package', 'public', 'private'];
const MEMBER_KINDS: readonly SwiftMemberKind[] = ['value', 'func', 'case'];
/** One letter for the kind and the access of a member: `a` to `l`. */
const MEMBER_CODES = 'abcdefghijkl';
const IMPORT_KINDS: readonly string[] = ['struct', 'class', 'enum', 'protocol', 'typealias', 'func', 'let', 'var'];

/** `tuple` without its empty tail; an empty list in the middle is written `0`. */
function packed(tuple: unknown[]): unknown[] {
  const out = tuple.map((v) => (Array.isArray(v) && v.length === 0 ? 0 : v));
  while (out.length > 0 && out[out.length - 1] === 0) out.pop();
  return out;
}

const encodeMember = (m: SwiftMember): string => MEMBER_CODES[MEMBER_KINDS.indexOf(m.kind) * 4 + ACCESS_NAMES.indexOf(m.access)] + m.name;

export function encodeSwiftFacts(facts: SwiftFileFacts): string {
  return JSON.stringify(packed([
    VERSION,
    facts.damaged ? 1 : 0,
    facts.unseen,
    facts.imports.map((i) => packed([i.path, i.kind ?? 0, i.attributes])),
    facts.declarations.map((d) => packed([d.key, KINDS[KIND_NAMES.indexOf(d.kind)]! + ACCESS[ACCESS_NAMES.indexOf(d.access)]!, d.members.map(encodeMember), d.supers, d.params, d.alias, d.unseen])),
    facts.extensions.map((e) => packed([e.name, e.members.map(encodeMember), e.supers, e.unseen])),
  ]));
}

class Unreadable extends Error {}

function fail(): never {
  throw new Unreadable();
}

const text = (value: unknown): string => (typeof value === 'string' && value !== '' ? value : fail());
const list = (value: unknown): unknown[] => (value === undefined || value === 0 ? [] : Array.isArray(value) ? value : fail());
const texts = (value: unknown): string[] => list(value).map(text);
const tuple = (value: unknown, most: number): unknown[] => (Array.isArray(value) && value.length >= 1 && value.length <= most ? value : fail());

function member(value: unknown): SwiftMember {
  const written = text(value);
  const code = MEMBER_CODES.indexOf(written[0]!);
  if (code === -1 || written.length === 1) fail();
  return { name: written.slice(1), kind: MEMBER_KINDS[Math.floor(code / 4)]!, access: ACCESS_NAMES[code % 4]! };
}

function declaration(value: unknown): SwiftDeclaration {
  const [key, code, members, supers, params, alias, unseen] = tuple(value, 7);
  const written = text(code);
  const kind = KIND_NAMES[KINDS.indexOf(written[0]!)];
  const access = ACCESS_NAMES[ACCESS.indexOf(written[1] ?? ' ')];
  if (written.length !== 2 || kind === undefined || access === undefined) fail();
  return { key: text(key), kind, access, alias: texts(alias), supers: texts(supers), params: texts(params), members: list(members).map(member), unseen: texts(unseen) };
}

function extension(value: unknown): SwiftExtension {
  const [name, members, supers, unseen] = tuple(value, 4);
  return { name: text(name), supers: texts(supers), members: list(members).map(member), unseen: texts(unseen) };
}

function imported(value: unknown): SwiftImport {
  const [path, kind, attributes] = tuple(value, 3);
  const read = { path: text(path), attributes: texts(attributes) };
  if (kind === undefined || kind === 0) return read;
  return IMPORT_KINDS.includes(text(kind)) ? { ...read, kind: kind as SwiftImportKind } : fail();
}

/** What `encodeSwiftFacts` wrote, or undefined for any other text: such a file is unknown, never read in part. */
export function decodeSwiftFacts(record: string): SwiftFileFacts | undefined {
  try {
    const [version, damaged, unseen, imports, declarations, extensions] = tuple(JSON.parse(record), 6);
    if (version !== VERSION || (damaged !== undefined && damaged !== 0 && damaged !== 1)) return undefined;
    return { damaged: damaged === 1, unseen: texts(unseen), imports: list(imports).map(imported), declarations: list(declarations).map(declaration), extensions: list(extensions).map(extension) };
  } catch (error) {
    if (error instanceof Unreadable || error instanceof SyntaxError) return undefined;
    throw error;
  }
}
