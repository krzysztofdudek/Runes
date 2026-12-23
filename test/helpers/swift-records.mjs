// Records of Swift files written by hand, and a small stand-in for the order of lookup (swift-resolve.mts), enough to bind the names the tests write.
import { swiftKeySegments, swiftWrittenParts } from '../../dist/relations/extractors/swift-facts.mjs';

/** A member is one of the type itself unless it says `static: false`. */
const member = (access) => (item) => {
  const { static: ofType = true, ...rest } = typeof item === 'string' ? { name: item } : item;
  return { access, kind: 'value', ...rest, ...(ofType && { static: true }) };
};

export const decl = (key, kind = 'struct', more = {}) => ({
  key, kind, access: 'internal', alias: [], supers: [], params: [], unseen: [], ...more, members: (more.members ?? []).map(member(more.access ?? 'internal')),
});
export const ext = (name, more = {}) => ({ name, selfTypes: [], supers: [], unseen: [], ...more, members: (more.members ?? []).map(member('internal')) });
export const record = (declarations = [], extensions = [], more = {}) => ({ damaged: false, unseen: [], imports: [], declarations, extensions, ...more });

/** `Sources/App/a/X.swift` is in the module `App`; any other path is in none. `access` says how a file imports a module: by default as its record writes it. */
export function world(files, more = {}) {
  const moduleOf = (file) => /^Sources\/([^/]+)\//.exec(file)?.[1];
  const imported = (file) => files.get(file)?.imports ?? [];
  const built = {
    moduleOf,
    packageOf: more.packageOf ?? (() => 'p'),
    sight: (file, module) => {
      const found = imported(file).find((i) => i.path === module);
      return found === undefined ? undefined : found.attributes.includes('testable') ? 'testable' : 'public';
    },
    loads(file, module) {
      const seen = new Set([moduleOf(file)]);
      for (const loaded of seen) for (const [other, facts] of files) if (moduleOf(other) === loaded) for (const i of facts?.imports ?? []) seen.add(i.path);
      return seen.has(module);
    },
    bind(written, file, within, types) {
      const { names } = swiftWrittenParts(written);
      const module = moduleOf(file);
      let found;
      for (const around of types.around(file, within)) {
        for (const type of around.types) {
          const got = types.member(type, names[0], file, { protocols: false, values: false });
          if (got.type !== undefined) found ??= got.type;
        }
      }
      found ??= types.top(module, names[0], file);
      for (const i of imported(file)) found ??= types.top(i.path, names[0], file);
      let rest = names.slice(1);
      if (found === undefined && names.length > 1) {
        found = types.top(names[0], names[1], file);
        rest = names.slice(2);
      }
      if (found === undefined) {
        const library = types.library(names[0], names[1] ?? '', file);
        if (names.length === 2 && library.type !== undefined) return { type: library.type };
        return { why: 'outside' };
      }
      for (const name of rest) {
        const got = types.member(found, name, file, { protocols: false, values: false });
        if (got.ambiguous !== undefined) return { why: 'ambiguous', files: got.ambiguous };
        if (got.type === undefined) return { why: got.unfollowed ? 'unfollowed' : 'outside' };
        found = got.type;
      }
      return { type: found };
    },
  };
  return built;
}

export function lookup(makeSwiftTypes, entries, more) {
  const files = new Map(entries);
  return makeSwiftTypes(files, world(files, more));
}

export const filesOf = (answer) => answer.type?.files;
export const segments = swiftKeySegments;
