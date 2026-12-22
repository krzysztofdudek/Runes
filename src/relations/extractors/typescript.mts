import type { Node } from 'web-tree-sitter';
import path from 'node:path';
import { walk } from '../../ast/walk.mjs';
import { lineReader, type LineOf } from './lines.mjs';
import { walkScoped } from './scope-walk.mjs';
import type { DependencyExtractor, DetectedDep, DeclaredSymbol, ParsedFile, TargetHint } from './types.mjs';
import { single } from './types.mjs';

/**
 * TypeScript / TSX / JavaScript dependency extractor.
 *
 * v1 scope = EXISTENCE, not relation type. A dependency edge is established
 * ONLY by a module-specifier-bearing construct: a static import, a re-export
 * with a source, `import x = require(...)`, a `require(...)` call, an
 * `import(...)` with a string-literal specifier (in a value or a type position),
 * `vi.mock('<lit>')` and `jest.mock('<lit>')` with a string-literal path, and the
 * other calls of `vi` and `jest` that take a module's path (`jest.requireActual`,
 * `vi.importActual`, `vi.doMock`, `jest.unmock`, a chained `jest.mock('a').mock('b')`),
 * a module augmentation `declare module '<spec>' { … }`,
 * `new URL('<lit>', import.meta.url)`, or a file an Angular `@Component` names (`templateUrl`, `styleUrl`, `styleUrls`); the hints of the last two carry the call form `'new-url'`. Usage-site nodes (extends, implements, calls,
 * JSX, type references) would only REFINE the relation type of an
 * already-imported binding, and v1 does not enforce relation type — so this
 * extractor performs NO usage-site refinement. It emits exactly one path hint
 * per import-bearing statement.
 *
 * TYPE-ONLY REFERENCES ARE EDGES — ONE RULE FOR EVERY SPELLING. A relation
 * edge records that one node's code depends on another's, and a file that
 * compiles only because another module declares a type depends on that module
 * as much as a file that loads it: change or remove the type and the importer
 * breaks. So a type-only reference gives its edge exactly like a value import:
 * `import type { T } from`, an all-inline `import { type A } from`,
 * `export type { X } from`, `export type * [as ns] from`,
 * `import type X = require(…)`, an `import('…')` in a TYPE position
 * (`typeof import('./x')`, `let v: import('./x').T`, the type side of
 * `as`/`satisfies`, a type argument). A module augmentation
 * `declare module '<spec>' { … }` extends the declarations of the module it
 * names and compiles only against it, so it gives an edge too — when it IS an
 * augmentation: a relative name (TypeScript accepts a relative name only as an
 * augmentation), or any name without a `*` wildcard in a file that is itself a
 * module (a top-level import or export). The same header in a script file is
 * an ambient module declaration: it declares a module's shape instead of
 * depending on one, and stays silent, as does a wildcard pattern
 * (`declare module '*.css'`). Before 6.1.0 the statement forms were silent
 * while the type-position forms emitted; 6.1.0 makes every spelling an edge.
 *
 * Every non-empty specifier is emitted — relative ('./', '../'), root-absolute
 * ('/src/…'), package-internal ('#…') and bare ('@scope/pkg', 'lib/x'). The
 * resolver decides: a bare specifier becomes an edge only when the repository
 * itself defines it (a tsconfig `paths`/`baseUrl` mapping, or an in-repo
 * package.json `name`), and stays silent for an external package. A specifier
 * carrying a URL scheme (`node:path`, `https:`, `virtual:`) is emitted too: a
 * consumer that asks where a use goes learns that it leaves.
 *
 * GRAMMAR RECOVERY. A grammar can turn valid modern syntax into an ERROR
 * region that swallows a statement. On the shipped TS/TSX/JS grammars the known
 * case is a re-export with import attributes (`export … from '…' with { … }`),
 * which disappears as a statement in all three; older builds also swallowed the
 * statements after `for (await using …)` and, in .tsx, after an
 * `import('x').T<U>` annotation, and the palette pins that those imports keep
 * their edge. A swallowed import is a real dependency with no edge, so every
 * source line an ERROR node touches is rescanned for a line-anchored
 * import/re-export statement (see `recoverFromErrors`); a recovered type-only
 * statement gives its edge like any other.
 */

type CallForm = Extract<TargetHint, { kind: 'path' }>['callForm'];

const ESCAPED: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0', '\n': '', '\r': '', '\u2028': '', '\u2029': '' };

/** The character an escape sequence of a literal stands for; none for a line continuation. */
function unescaped(sequence: string): string {
  const code = /^\\(?:x|u\{?)([0-9a-f]+)\}?$/i.exec(sequence);
  if (code !== null) {
    const point = parseInt(code[1], 16);
    return point > 0x10ffff ? sequence : String.fromCodePoint(point);
  }
  return ESCAPED[sequence[1]] ?? sequence.slice(1);
}

/** The value of a `string` node or of a `template_string` with no substitution: the grammar splits it at each escape. */
function literalValue(literal: Node): string {
  let value = '';
  for (const child of literal.namedChildren) {
    if (child?.type === 'string_fragment') value += child.text;
    else if (child?.type === 'escape_sequence') value += unescaped(child.text);
  }
  return value;
}

/** The value of a `string` node, or undefined for any other. */
function specifierFromStringNode(stringNode: Node | null): string | undefined {
  return stringNode === null || stringNode.type !== 'string' ? undefined : literalValue(stringNode);
}

/** Read the specifier from a node that carries a `source` field (import/export/import_require_clause). */
function specifierFromSource(node: Node): string | undefined {
  return specifierFromStringNode(node.childForFieldName('source'));
}

/**
 * Specifier from a dynamic-import / require ARGUMENT. Accepts a plain `string`
 * literal, OR a no-substitution `template_string` (a backtick literal with no
 * `${…}`) — both are static and statically resolvable, and TS/esbuild/Node treat
 * them identically. An INTERPOLATED template literal is genuinely non-static and
 * yields undefined (skipped), as do identifiers and other non-literal expressions.
 */
function specifierFromCallArg(arg: Node): string | undefined {
  if (arg.type === 'string') return specifierFromStringNode(arg);
  if (arg.type !== 'template_string') return undefined;
  if (arg.namedChildren.some((child) => child?.type === 'template_substitution')) return undefined; // interpolated → non-static
  // Empty template (``) → ''. emit() ignores ''.
  return literalValue(arg);
}

/** A string with a URL scheme (`https://…`, `data:…`): as the address of a `new URL`, no path from the file that writes it. */
const URL_SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/** First argument of a call_expression / new_expression, or null. */
function argumentAt(call: Node, index: number): Node | null {
  const args = call.childForFieldName('arguments');
  if (args === null) return null;
  let seen = 0;
  for (const arg of args.namedChildren) {
    if (arg === null || arg.type === 'comment') continue;
    if (seen === index) return arg;
    seen++;
  }
  return null;
}

// The calls of Vitest's `vi` and Jest's `jest` whose first argument is the path of a module they replace, load or restore.
const MODULE_CALLS = new Map<string, ReadonlySet<string>>([
  ['vi', new Set(['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'])],
  ['jest', new Set(['mock', 'doMock', 'unmock', 'dontMock', 'deepUnmock', 'setMock', 'requireActual', 'requireMock', 'createMockFromModule', 'unstable_mockModule', 'unstable_unmockModule'])],
]);
// The calls of `jest` that return the `jest` object, so another call can be chained on them (Jest's API reference: "Returns the jest object for chaining"); Vitest's module calls return nothing to chain on, and `requireActual` returns the module.
const JEST_CHAINED = new Set([
  'mock', 'doMock', 'unmock', 'dontMock', 'deepUnmock', 'setMock', 'resetModules', 'disableAutomock', 'enableAutomock',
  'clearAllMocks', 'resetAllMocks', 'restoreAllMocks', 'useFakeTimers', 'useRealTimers', 'retryTimes', 'setTimeout',
  'isolateModules', 'autoMockOff', 'autoMockOn', 'onGenerateMock', 'setTimerTickMode', 'unstable_mockModule', 'unstable_unmockModule',
]);

/** The callee of a call that names a module by its path: `vi.mock(…)`, `jest.requireActual(…)` and the other {@link MODULE_CALLS}, also on a chain of Jest's (`jest.mock('a').mock('b')`). `chains` remembers, by node id, which calls of the file are such a Jest chain, so a long chain is read once. */
function isMockCallee(fn: Node, chains: Map<number, boolean>): boolean {
  if (fn.type !== 'member_expression') return false;
  const object = fn.childForFieldName('object');
  const property = fn.childForFieldName('property');
  if (object === null || property === null) return false;
  const mocker = object.type === 'identifier' ? object.text : isJestChain(object, chains) ? 'jest' : undefined;
  return mocker !== undefined && MODULE_CALLS.get(mocker)?.has(property.text) === true;
}

/** Whether a node is a call of a {@link JEST_CHAINED} method on `jest` or on such a call, which returns the `jest` object. The chain is walked down without recursion, so a long one cannot exhaust the stack. */
function isJestChain(node: Node, chains: Map<number, boolean>): boolean {
  const pending: Node[] = [];
  let answer: boolean | undefined;
  let at: Node | null = node;
  while (answer === undefined) {
    if (at === null || at.type !== 'call_expression') {
      answer = false;
      break;
    }
    answer = chains.get(at.id);
    if (answer !== undefined) break;
    const fn: Node | null = at.childForFieldName('function');
    const object: Node | null = fn?.type === 'member_expression' ? fn.childForFieldName('object') : null;
    const property = fn?.type === 'member_expression' ? fn.childForFieldName('property') : null;
    pending.push(at);
    if (object === null || property === null || !JEST_CHAINED.has(property.text)) answer = false;
    else if (object.type === 'identifier') answer = object.text === 'jest';
    else at = object;
  }
  // Every call on the way down is a chain exactly when the innermost one is: a link that is no chained call ended the walk with false.
  for (const call of pending) chains.set(call.id, answer);
  return answer;
}

// The nodes a decorator of a class stands in: the class, or the `export` it is written before. In a class the reader could not read whole it stands in an ERROR node.
const HOLDS_CLASS_DECORATOR = new Set(['class_declaration', 'abstract_class_declaration', 'class', 'export_statement', 'ERROR']);

/** The literals a `@Component(…)` decorator of a class names its template and stylesheets with: `templateUrl` and `styleUrl`, and each entry of a `styleUrls` array, among the keys of the first argument itself. The decorator is known by the name of the call alone, so Stencil's counts as Angular's does. */
function componentFiles(decorator: Node): Node[] {
  const call = decorator.namedChildren.find((c) => c !== null && c.type !== 'comment');
  if (call === null || call === undefined || call.type !== 'call_expression') return [];
  const fn = call.childForFieldName('function');
  if (fn === null || fn.type !== 'identifier' || fn.text !== 'Component') return [];
  const object = argumentAt(call, 0);
  if (object === null || object.type !== 'object') return [];
  // A key written twice holds its last value.
  const values = new Map<string, Node>();
  for (const pair of object.namedChildren) {
    if (pair === null || pair.type !== 'pair') continue;
    const key = pair.childForFieldName('key');
    const value = pair.childForFieldName('value');
    if (key === null || value === null) continue;
    const name = key.type === 'property_identifier' ? key.text : specifierFromStringNode(key);
    if (name !== undefined) values.set(name, value);
  }
  const list = values.get('styleUrls');
  const listed = list?.type === 'array' ? list.namedChildren.filter((c): c is Node => c !== null) : [];
  return [values.get('templateUrl'), values.get('styleUrl'), ...listed].filter((c): c is Node => c !== undefined);
}

/** A literal that addresses a file from the file that writes it, as the specifier of a `new-url` use: `./` is added where the address starts with neither `.` nor `/`. None for a scheme, `//`, or a query or a fragment alone. */
function relativeAddress(address: string | undefined): string | undefined {
  if (address === undefined || address === '' || /^[?#]/.test(address) || URL_SCHEME.test(address) || address.startsWith('//')) return undefined;
  return address.startsWith('.') || address.startsWith('/') ? address : `./${address}`;
}

/** True for the expression `import.meta.url`. */
function isImportMetaUrl(node: Node | null): boolean {
  if (node === null || node.type !== 'member_expression') return false;
  const object = node.childForFieldName('object');
  const property = node.childForFieldName('property');
  return object !== null && object.type === 'meta_property' && object.text.replace(/\s+/g, '') === 'import.meta'
    && property !== null && property.text === 'url';
}

/**
 * Line-anchored statement forms rescanned inside ERROR regions. The clause
 * between the keyword and `from` is restricted to the characters an import or
 * re-export clause can hold (identifiers, braces, commas, `*`, whitespace), so
 * an expression or a string that merely contains the word `from` never matches.
 */
const RECOVERY_PATTERNS: RegExp[] = [
  // import x from '…' · import { a, type B } from '…' · import * as ns from '…' · import type … · import defer * as …
  // export { a } from '…' · export * from '…' · export * as ns from '…' · export type { … } from '…'
  // A type-only one may carry `with { 'resolution-mode': 'import' }`, which groups 4 and 5 read.
  /^[ \t]*(?:import|export)\b([\w$\s{},*]*?)\bfrom[ \t]*(['"])([^'"\r\n]+)\2(?:\s*(?:with|assert)\s*\{\s*(['"])resolution-mode\4\s*:\s*(['"])(import|require)\5\s*,?\s*\})?/gm,
  // import './side-effect'
  /^[ \t]*import()[ \t]*(['"])([^'"\r\n]+)\2/gm,
  // import x = require('…') · export import x = require('…') · import type x = require('…')
  /^[ \t]*(?:export[ \t]+)?import([ \t]+(?:type[ \t]+)?)[\w$]+[ \t]*=[ \t]*require[ \t]*\([ \t]*(['"])([^'"\r\n]+)\2/gm,
];

/** The call form a `resolution-mode` value stands for: `require` reads as a `require()` does, `import` is `'esm'`, the `import` condition whatever the file and the module setting. Any other value is no mode. */
function modeOf(value: string | undefined): 'require' | 'esm' | undefined {
  return value === 'require' ? 'require' : value === 'import' ? 'esm' : undefined;
}

/** The mode a `{ 'resolution-mode': '…' }` object names, or undefined. */
function modeOfAttributes(object: Node | null | undefined): 'require' | 'esm' | undefined {
  if (object === null || object === undefined || object.type !== 'object') return undefined;
  // A list of more than the one entry is reported by the compiler, which resolves by the format of the file.
  if (object.namedChildren.filter((c) => c !== null && c.type !== 'comment').length !== 1) return undefined;
  for (const pair of object.namedChildren) {
    if (pair === null || pair.type !== 'pair') continue;
    if (specifierFromStringNode(pair.childForFieldName('key')) === 'resolution-mode') return modeOf(specifierFromStringNode(pair.childForFieldName('value')));
  }
  return undefined;
}

/** The mode the `resolution-mode` attribute of a type-only import declaration names (`import type … from 'x' with { 'resolution-mode': 'import' }`), or undefined. The compiler reads the attribute only where the whole declaration is type-only, so an inline `import { type T }` and a value import carry none. */
function modeOfImportStatement(node: Node): 'require' | 'esm' | undefined {
  if (node.child(1)?.type !== 'type') return undefined;
  const attribute = node.namedChildren.find((c) => c !== null && c.type === 'import_attribute');
  return attribute === null || attribute === undefined ? undefined : modeOfAttributes(attribute.namedChild(0));
}

/** The mode the options of an import type name (`import('x', { with: { 'resolution-mode': 'import' } }).T`), or undefined. */
function modeOfImportType(call: Node): 'require' | 'esm' | undefined {
  const options = argumentAt(call, 1);
  if (options === null || options.type !== 'object') return undefined;
  for (const pair of options.namedChildren) {
    if (pair === null || pair.type !== 'pair') continue;
    const key = pair.childForFieldName('key')?.text;
    if (key === 'with' || key === 'assert') return modeOfAttributes(pair.childForFieldName('value'));
  }
  return undefined;
}

/** Zero-based rows touched by any ERROR node in the tree (empty for an error-free parse). An ERROR node's rows hold those of every node below it, so the walk does not descend into one: each row is added once per outermost ERROR, not once per nested one. */
function errorRows(root: Node): Set<number> {
  const rows = new Set<number>();
  if (!root.hasError) return rows;
  walk(root, (node) => {
    if (node.type !== 'ERROR') return undefined;
    for (let r = node.startPosition.row; r <= node.endPosition.row; r++) rows.add(r);
    return false;
  });
  return rows;
}

/**
 * Re-find import/re-export statements the grammar swallowed into an ERROR
 * region. A match counts only when one of the rows it spans is touched by an
 * ERROR node, so a clean parse (the common case) never runs a regex at all and
 * a regex never second-guesses a statement the grammar parsed. Returns
 * (specifier, 1-based line of the statement keyword) pairs.
 */
function recoverFromErrors(file: ParsedFile, lineOf: LineOf): Array<{ specifier: string; line: number; mode?: 'require' | 'esm' }> {
  const rows = errorRows(file.tree.rootNode);
  if (rows.size === 0) return [];
  const out: Array<{ specifier: string; line: number; mode?: 'require' | 'esm' }> = [];
  const content = file.content;
  // Row of every offset, computed lazily from newline positions.
  const lineStarts: number[] = [0];
  for (let i = 0; i < content.length; i++) if (content.charCodeAt(i) === 10) lineStarts.push(i + 1);
  const rowOf = (offset: number): number => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  for (const pattern of RECOVERY_PATTERNS) {
    pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(content)) !== null) {
      const keywordOffset = m.index + (m[0].length - m[0].trimStart().length);
      const first = rowOf(keywordOffset);
      const last = rowOf(m.index + m[0].length - 1);
      let touched = false;
      for (let r = first; r <= last && !touched; r++) touched = rows.has(r);
      if (!touched) continue;
      const mode = m[6] !== undefined && /^\s*type\b/.test(m[1]) ? modeOf(m[6]) : undefined;
      const line = lineOf({ startIndex: keywordOffset, startPosition: { row: first, column: keywordOffset - lineStarts[first] } });
      out.push(mode === undefined ? { specifier: m[3], line } : { specifier: m[3], line, mode });
    }
  }
  return out;
}

/** True for a pattern ambient module name (`*.css`, `virtual:*`), which names no module. */
function isWildcardModuleName(name: string): boolean {
  return name.includes('*');
}

/** True when the file is an ES module: a top-level import or export statement. */
function isModuleFile(root: Node): boolean {
  return root.namedChildren.some((c) => c !== null && (c.type === 'import_statement' || c.type === 'export_statement'));
}

/**
 * The specifier of a module augmentation `declare module '<spec>' { … }`, or
 * undefined when the header is an ambient module declaration instead. A relative
 * name is always an augmentation (TypeScript rejects a relative ambient name); any
 * other non-wildcard name is an augmentation only inside a module file.
 */
function augmentationSpecifier(moduleNode: Node, inModuleFile: boolean): string | undefined {
  const name = moduleNode.childForFieldName('name');
  if (name === null || name.type !== 'string') return undefined;
  const spec = specifierFromStringNode(name);
  if (spec === undefined || isWildcardModuleName(spec)) return undefined;
  if (spec.startsWith('.') || inModuleFile) return spec;
  return undefined;
}

// The grammar reads `typeof import('x')` and `import('x').T` as call expressions inside these type nodes.
const TYPE_POSITION_ANCESTORS = new Set([
  'type_query',
  'type_annotation',
  'type_predicate',
  'conditional_type',
  'readonly_type',
  'infer_type',
  'index_type_query',
  'lookup_type',
  'parenthesized_type',
  'type_arguments',
  'constraint',
  'default_type',
  'union_type',
  'intersection_type',
  'tuple_type',
  'array_type',
  'generic_type',
  'function_type',
  'object_type',
]);
// Nodes whose first named child is a value or a name and whose other named children are types.
const TYPE_ON_THE_RIGHT = new Set(['type_alias_declaration', 'as_expression', 'satisfies_expression']);
// The grammar cannot read an import type in some places and parses the line as expressions, in an ERROR node or not. Where a token that only introduces a type comes right before the import chain, the chain is a type.
const TYPE_INTRODUCERS = new Set(['keyof', 'is', 'infer', 'readonly', 'unique', '|', '&', '${']);

/** The import() call at the foot of `import('x')`, `import('x').T` or `import('x').T.U`, or undefined when the node is not such a chain. */
function importCallOf(node: Node | null): Node | undefined {
  let cur = node;
  while (cur !== null && cur.type === 'member_expression') cur = cur.childForFieldName('object');
  return cur !== null && cur.type === 'call_expression' && cur.childForFieldName('function')?.type === 'import' ? cur : undefined;
}

/**
 * The import() calls a node's own children make import types where the grammar does not say so: the one type argument of `B<import('x').T>` read as `B < import('x').T > …` (a class heritage, a tagged template, a call, whose `>` and parameters come as an ERROR node beside the comparison, found among the children of the node that holds both), an import chain in the pattern of a parameter, where a parenthesized type `(import('x').T)` was read as an arrow function's parameters, and a chain after a token that only introduces a type inside an ERROR node (`keyof`, a template literal type's `${`).
 */
function misreadImportTypes(node: Node): Node[] {
  const found: Node[] = [];
  const add = (chain: Node | null): void => {
    const call = importCallOf(chain);
    if (call !== undefined) found.push(call);
  };
  if (node.type === 'binary_expression' && node.childForFieldName('operator')?.type === '>') {
    const left = node.childForFieldName('left');
    if (left !== null && left.type === 'binary_expression' && left.childForFieldName('operator')?.type === '<') add(left.childForFieldName('right'));
  } else if (node.type === 'required_parameter' || node.type === 'optional_parameter') {
    add(node.namedChild(0));
  }
  // Only a node that holds an ERROR node can hold either shape below, so a file that parses cleanly lists no children here.
  if (!node.hasError) return found;
  const children = node.children;
  for (let i = 1; i < children.length; i++) {
    const before = children[i - 1];
    const here = children[i];
    if (before === null || here === null) continue;
    // `g<import('x').T>()`: the `>` and the empty parameters that follow are an ERROR node beside the comparison. Read from the parent, because tree-sitter finds a node's next sibling by searching down from the root.
    if (here.type === 'ERROR' && before.type === 'binary_expression' && here.child(0)?.type === '>' && before.childForFieldName('operator')?.type === '<') add(before.childForFieldName('right'));
    if (node.type === 'ERROR' && !before.isNamed && TYPE_INTRODUCERS.has(before.type)) add(here);
  }
  return found;
}

function uses(file: ParsedFile): DetectedDep[] {
  const out: DetectedDep[] = [];
  const seen = new Set<string>();
  const mockChains = new Map<number, boolean>();
  const lineOf = lineReader(file.content);

  const emitAt = (specifier: string | undefined, line: number, callForm?: CallForm): void => {
    if (specifier === undefined || specifier === '') return;
    const dedupKey = `${specifier}\n${line}\n${callForm ?? ''}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    out.push(single(callForm === undefined ? { kind: 'path', specifier } : { kind: 'path', specifier, callForm }, 'import', line));
  };
  const emit = (specifier: string | undefined, node: Node, callForm?: CallForm): void =>
    emitAt(specifier, lineOf(node), callForm);

  const inModuleFile = isModuleFile(file.tree.rootNode);

  // Whether a node lies in a type, carried down the walk: an import('x') there is an import type, which TypeScript resolves by the format of its file as an import statement is, not a dynamic import() call.
  const typeSide = new Set<number>();
  walkScoped(file.tree.rootNode, false, (node, inheritedInType, parent) => {
    const inType = inheritedInType || typeSide.has(node.id);
    if (TYPE_ON_THE_RIGHT.has(node.type)) for (const c of node.namedChildren.slice(1)) if (c !== null) typeSide.add(c.id);
    for (const call of misreadImportTypes(node)) typeSide.add(call.id);
    switch (node.type) {
      case 'import_statement': {
        // Every form gives its edge, type-only ones included (`import type …`,
        // `import { type A }`, `import type x = require('./e')`).
        // `import x = require('./e')` — the source sits on import_require_clause. Every
        // other form carries its source on the statement itself.
        const requireClause = node.namedChildren.find(
          (c): c is Node => c !== null && c.type === 'import_require_clause',
        );
        if (requireClause) {
          emit(specifierFromSource(requireClause), node, 'require');
          break;
        }
        emit(specifierFromSource(node), node, modeOfImportStatement(node));
        break;
      }
      case 'export_statement': {
        // A `source` field is present ONLY on re-exports (`export ... from '...'`,
        // `export * from '...'`). A local export has none. `export type { … } from`,
        // `export type * from` and an all-inline-type clause give their edge too.
        emit(specifierFromSource(node), node);
        break;
      }
      case 'call_expression': {
        const fn = node.childForFieldName('function');
        if (fn === null) break;
        // Dynamic import: callee is a node of type `import` (not an identifier).
        // Require: callee is an identifier whose text is `require`.
        const isDynamicImport = fn.type === 'import';
        const isRequire = fn.type === 'identifier' && fn.text === 'require';
        const isMock = isMockCallee(fn, mockChains);
        if (!isDynamicImport && !isRequire && !isMock) break;
        // An import type (`typeof import('./x')`, `let v: import('./x').T`) is a
        // dependency like a value-position import() and gives the same edge.
        const arg = argumentAt(node, 0);
        if (arg === null) break;
        // A plain string literal OR a no-substitution template literal yields a
        // static specifier; an interpolated template literal / identifier / other
        // expression is non-literal and skipped (specifierFromCallArg returns undefined).
        emit(specifierFromCallArg(arg), node, isRequire ? 'require' : inType ? modeOfImportType(node) : 'import');
        break;
      }
      case 'module': {
        // `declare module './x' { … }` augments ./x (see augmentationSpecifier).
        emit(augmentationSpecifier(node, inModuleFile), node);
        break;
      }
      case 'new_expression': {
        // `new URL('./worker.js', import.meta.url)`, the address of an asset or a worker. Only a literal first argument and a literal `import.meta.url` base count; any other base is a runtime URL.
        const ctor = node.childForFieldName('constructor');
        if (ctor === null || ctor.type !== 'identifier' || ctor.text !== 'URL') break;
        if (!isImportMetaUrl(argumentAt(node, 1))) break;
        const first = argumentAt(node, 0);
        // A URL reads an escaped backslash as a slash, so a literal with an escape is not read.
        if (first === null || first.namedChildren.some((c) => c?.type === 'escape_sequence')) break;
        // What a URL drops: tabs and line ends anywhere, control characters and spaces at the two ends, and no other white space.
        const address = specifierFromCallArg(first)?.replace(/[\t\n\r]/g, '').replace(/^[\0- ]+|[\0- ]+$/g, '');
        // A query or a fragment alone is the file itself.
        emit(relativeAddress(address), node, 'new-url');
        break;
      }
      case 'decorator': {
        // Angular reads the file at the address, from the folder of the component, and tries no ending: the call form of `new URL`, which resolves the same way.
        if (HOLDS_CLASS_DECORATOR.has(parent()?.type ?? '')) for (const literal of componentFiles(node)) emit(relativeAddress(specifierFromCallArg(literal)), literal, 'new-url');
        break;
      }
      default:
        break;
    }
    return inType || TYPE_POSITION_ANCESTORS.has(node.type) ? true : undefined;
  });

  for (const { specifier, line, mode } of recoverFromErrors(file, lineOf)) {
    // The grammar reads a `with` clause that starts on the next line as a statement of its own, so the walk has read the declaration without its mode; the recovery reads it with the mode, and replaces that reading.
    if (mode !== undefined) {
      const bare = out.findIndex((d) => d.line === line && d.candidates.length === 1 && d.candidates[0].kind === 'path' && d.candidates[0].specifier === specifier && d.candidates[0].callForm === undefined);
      if (bare !== -1) out.splice(bare, 1);
    }
    emitAt(specifier, line, mode);
  }

  return out;
}

const TOP_LEVEL_DECLARATION_TYPES = new Set([
  'class_declaration',
  'abstract_class_declaration',
  'interface_declaration',
  'function_declaration',
  'enum_declaration',
]);

/** The declarations at module top level, in document order: each one directly under `program`, or wrapped in an `export_statement` that is itself directly under `program`. They are read as the children of those two nodes, never by asking a node for its parent, which tree-sitter answers by searching down from the root, so the cost grows with the size of the file for every declaration asked about. A root that is no `program` (a file the grammar could not read as one) holds none. */
function declarations(file: ParsedFile): DeclaredSymbol[] {
  const out: DeclaredSymbol[] = [];
  const root = file.tree.rootNode;
  if (root.type !== 'program') return out;
  const lineOf = lineReader(file.content);
  const declare = (node: Node): void => {
    if (!TOP_LEVEL_DECLARATION_TYPES.has(node.type)) return;
    const nameNode = node.childForFieldName('name');
    if (nameNode !== null) out.push({ symbolKey: nameNode.text, line: lineOf(node) });
  };
  for (const child of root.children) {
    if (child === null) continue;
    declare(child);
    if (child.type === 'export_statement') for (const inner of child.children) if (inner !== null) declare(inner);
  }
  return out;
}

export const typescriptExtractor: DependencyExtractor = {
  languages: new Set(['typescript', 'tsx', 'javascript']),
  // rev 5: a type-only import or re-export and an import type that carry the `resolution-mode` attribute carry the mode it names, `require` or `esm`;
  // rev 4: a require() call or `import x = require()` and a dynamic import() (not an import type) carry
  // their call form, which picks the `require` or `import` condition of an `exports` entry;
  // rev 3: every type-only reference gives its edge (statement forms, type-position
  // import(), `import type = require`) and a module augmentation names its module.
  // rev 2: bare/`#`/root-absolute specifiers emit (the resolver decides);
  // `new URL(…, import.meta.url)`; ERROR-region recovery.
  // rev 13: `templateUrl`, `styleUrl` and the strings of `styleUrls` of a `@Component(…)` decorator of a class give uses with the call form `new-url`.
  // rev 12: a specifier with a URL scheme gives a use; `new URL(…, import.meta.url)` carries the call form `new-url`, and one written with an escape gives no use; any other specifier written with an escape is its whole value.
  // rev 11: in a file with a line that ends with a lone CR, a use and a declaration carry the line an editor shows, counted by LF, CRLF and lone CR, and a component's script view keeps its lone CRs.
  // rev 10: the other calls of `vi` and `jest` that take a module's path, and a module call chained on a `jest` call that returns the `jest` object (`jest.mock('a').mock('b')`, `jest.resetModules().mock('b')`), give the use `vi.mock` gives.
  rev: 13,
  declarations,
  uses,
};

/** The script view of a single-file component the relation pass parses in place of its raw bytes. */
export interface SfcScriptView {
  /** Extractor language of the script blocks: `typescript`, `tsx` or `javascript`. */
  language: string;
  /** Path handed to the parser — the component's own path plus the grammar's extension. */
  parsePath: string;
  /** The component with every byte outside its `<script>` bodies blanked (line ends kept, a lone CR as well as an LF). */
  content: string;
}

const SFC_EXTENSIONS = new Set(['.vue', '.svelte']);

interface ScriptElement {
  attributes: string;
  tagStart: number;
  bodyStart: number;
  bodyEnd: number;
}

/** Elements whose content an HTML tokenizer reads as raw text, where a `<!--` is text. */
const RAW_TEXT_ELEMENTS = new Set(['iframe', 'noembed', 'noframes', 'noscript', 'style', 'textarea', 'title', 'xmp']);

/**
 * The `<script>` elements of a component, in document order. The markup is read as an
 * HTML tokenizer reads it: a `<!--` starts a comment only in markup text, so inside an
 * attribute value, a raw-text element, a Svelte `{…}` expression or a script body it is
 * text. A comment is skipped whole, and a `<!--` with no `-->` after it is text too.
 */
function scriptElements(content: string, svelte: boolean): ScriptElement[] {
  const elements: ScriptElement[] = [];
  const scriptOpen = /<script\b([^>]*)>/iy;
  const scriptClose = /<\/script\s*>/gi;
  const tagName = /[A-Za-z][^\s/>]*/y;
  let i = 0;
  let inTag = false;
  let quote = '';
  let previous = '';
  let name = '';
  let raw = '';
  let depth = 0;
  let stringQuote = '';
  // A search that finds no `-->` settles it for the rest of the component: no later `<!--` has one either.
  let noClose = false;
  // An opening tag needs a `>` after it, and its attributes reach to the first one, so none can start after the last `>`; trying one there would read to the end of the component every time.
  const lastClose = content.lastIndexOf('>');
  while (i < content.length) {
    if (content[i] === '<' && i < lastClose) {
      scriptOpen.lastIndex = i;
      const open = scriptOpen.exec(content);
      if (open !== null) {
        const bodyStart = i + open[0].length;
        scriptClose.lastIndex = bodyStart;
        const close = scriptClose.exec(content);
        if (close === null) break;
        elements.push({ attributes: open[1], tagStart: i, bodyStart, bodyEnd: close.index });
        i = close.index + close[0].length;
        inTag = false;
        quote = '';
        raw = '';
        depth = 0;
        stringQuote = '';
        continue;
      }
    }
    const c = content[i];
    if (raw !== '') {
      if (c === '<' && content.slice(i + 1, i + 2 + raw.length).toLowerCase() === `/${raw}`) raw = '';
      i++;
    } else if (depth > 0) {
      if (stringQuote !== '') {
        if (c === '\\') i++;
        else if (c === stringQuote) stringQuote = '';
      } else if (c === '"' || c === "'" || c === '`') {
        stringQuote = c;
      } else if (c === '{') {
        depth++;
      } else if (c === '}') {
        depth--;
      }
      i++;
    } else if (inTag) {
      const before = previous;
      if (!/\s/.test(c)) previous = c;
      if (quote !== '') {
        if (c === quote) quote = '';
      } else if ((c === '"' || c === "'") && before === '=') {
        quote = c;
      } else if (svelte && c === '{') {
        depth = 1;
      } else if (c === '>') {
        inTag = false;
        raw = RAW_TEXT_ELEMENTS.has(name) ? name : '';
      }
      i++;
    } else if (!noClose && content.startsWith('<!--', i)) {
      // `<!-->` and `<!--->` end the comment at once, as HTML reads them.
      const end = content.indexOf('-->', i + 2);
      if (end === -1) noClose = true;
      i = end === -1 ? i + 4 : end + 3;
    } else if (svelte && c === '{') {
      depth = 1;
      i++;
    } else {
      tagName.lastIndex = i + 1;
      const tag = c === '<' ? tagName.exec(content) : null;
      if (tag === null) {
        i++;
      } else {
        inTag = true;
        previous = '';
        name = tag[0].toLowerCase();
        i += 1 + tag[0].length;
      }
    }
  }
  return elements;
}

const SRC_ATTRIBUTE = /(?<=\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const SRC_RELATIVE = /^\.\.?\/[^"'\\\r\n]*$/;
// An LF, or a CR that no LF follows: the end of a line, as an editor shows it.
const LINE_END = /\n|\r(?!\n)/g;

/**
 * The import an element with a relative `src` and no body stands for, as `import "<src>";`.
 * It is written over the element's own tag, and only where it fits on the line the tag
 * starts on: the view must keep every line of the component where it was.
 */
function srcImport(element: ScriptElement, content: string): string | undefined {
  if (content.slice(element.bodyStart, element.bodyEnd).trim() !== '') return undefined;
  const m = SRC_ATTRIBUTE.exec(element.attributes);
  const src = m?.[1] ?? m?.[2] ?? m?.[3];
  if (src === undefined || !SRC_RELATIVE.test(src)) return undefined;
  const text = `import "${src}";`;
  LINE_END.lastIndex = element.tagStart;
  const lineEnd = LINE_END.exec(content)?.index ?? content.length;
  const roomEnd = Math.min(element.bodyStart, lineEnd);
  return element.tagStart + text.length <= roomEnd ? text : undefined;
}

/**
 * Vue and Svelte single-file components carry their imports in `<script>` blocks
 * (`<script>`, `<script setup lang="ts">`, `<script context="module">`). No shipped
 * grammar parses a whole component, so the relation pass parses a VIEW of it: every
 * byte outside a script body becomes a space (line ends are kept, a lone CR as
 * well as an LF, so every line number is the component's own), and the view is parsed with the TS, TSX or JS
 * grammar the blocks' `lang` names (`ts`/`typescript` → TS, `tsx` → TSX, otherwise
 * JS). Returns null for any other file, or a component with no script block outside
 * its HTML comments. A script element with a `src` and no body stands for the file it
 * names, as an import written over its own tag.
 */
export function sfcScriptView(filePath: string, content: string): SfcScriptView | null {
  if (!SFC_EXTENSIONS.has(path.posix.extname(filePath).toLowerCase())) return null;
  const elements = scriptElements(content, path.posix.extname(filePath).toLowerCase() === '.svelte');
  if (elements.length === 0) return null;
  let language = 'javascript';
  for (const element of elements) {
    const lang = /\blang\s*=\s*["']?([\w-]+)/i.exec(element.attributes)?.[1]?.toLowerCase();
    if (lang === 'tsx') language = 'tsx';
    else if ((lang === 'ts' || lang === 'typescript') && language !== 'tsx') language = 'typescript';
  }
  let view = '';
  let cursor = 0;
  const blanked = content.replace(/[^\n\r]|\r(?=\n)/g, ' ');
  for (const element of elements) {
    const injected = srcImport(element, content);
    const head = injected === undefined
      ? blanked.slice(cursor, element.bodyStart)
      : blanked.slice(cursor, element.tagStart) + injected + blanked.slice(element.tagStart + injected.length, element.bodyStart);
    view += head + content.slice(element.bodyStart, element.bodyEnd);
    cursor = element.bodyEnd;
  }
  view += blanked.slice(cursor);
  const ext = language === 'typescript' ? '.ts' : language === 'tsx' ? '.tsx' : '.js';
  return { language, parsePath: filePath + ext, content: view };
}
