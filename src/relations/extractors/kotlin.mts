import type { Node } from 'web-tree-sitter';
import { walk } from '../../ast/walk.mjs';
import { lineReader, type LineOf } from './lines.mjs';
import { indexScopes, walkScoped, walkWithParent, type ParentOf } from './scope-walk.mjs';
import type { DependencyExtractor, DetectedDep, DeclaredSymbol, ParsedFile, TargetHint } from './types.mjs';
import { single } from './types.mjs';
import { kotlinView, type KotlinView } from './kotlin-recover.mjs';
import { defaultImport, isCapitalised, samePackageGroup, type SamePackageScope } from './jvm-same-package.mjs';

/**
 * Kotlin dependency extractor — the FIRST language that resolves through the shared
 * SymbolTable rather than a path mapping.
 *
 * WHY A SYMBOL TABLE (not path arithmetic): Kotlin decouples a file's `package`
 * declaration from its directory (unlike Java's enforced package = directory layout),
 * and `.kts` scripts may have no package at all. So a file's FULLY-QUALIFIED names
 * cannot be derived from its path — they must be read from the parsed `package_header`
 * plus each declaration's simple name. `declarations()` therefore emits the FQNs this
 * file DEFINES (`<package>.<Name>`), which the pass folds into ONE shared SymbolTable;
 * `uses()` emits SYMBOL hints (the imported FQN) that resolve through that table via
 * `resolveUnique`. There is NO `resolve-path.ts` branch for Kotlin — symbol hints never
 * touch `resolvePathToFile`.
 *
 * v1 scope = EXISTENCE, not relation type. An inter-component edge in Kotlin comes from an IMPORT (an `import` statement names a fully-qualified symbol or, for a wildcard import, a package), from an inline fully-qualified type, and from a SIMPLE NAME of a type of the file's own package, which needs no import (see SAME-PACKAGE REFERENCES below). The extractor does not refine the relation type of a usage: it emits one symbol hint per import.
 *
 * SAME-PACKAGE REFERENCES. Every declaration of a package is visible by its simple name to every file of that package without an import, and a name an import gives (explicit or alias) beats the package, which beats a star import and the default imports. At each simple name in a type position (a `user_type`: a declaration's type, a supertype, a type argument, a cast, an `is` test, an annotation, a typealias target) and at a capitalised receiver or callee in an expression (`Foo.make()`, `Foo::class`, `Foo(...)`) the extractor emits ONE ordered candidate group: first the member types a supertype of an enclosing declaration may inherit (`<Super>+<Name>`), then `<package>.<Name>`, resolved through the shared JVM namespace (so a Java class of the package counts too) with the resolver's source-set rule (`main` never sees `test`). The group is NOT emitted when the name is a type parameter in scope, a declaration of the file (a class, object, function, property or typealias, nested and local ones included), an import (a plain one, or an alias), or, for an expression, a variable of the file (read file-wide). A file with a package it could not read in full, a file in the root package and a file with an unreadable type body emit nothing, in keeping with the fail-closed rule below. Known limits: a member type inherited from a supertype OUTSIDE the repository (or from a supertype's own supertype) is not known, so a type of the package with that name in another owner gives a false edge; a capitalised property or function inherited from a supertype outside this file shadows a package type used as a receiver or callee and is not seen; a lowercase name (a top-level function called without a receiver) is never read.
 *
 * D6 PROBE (empirically confirmed against the shipped tree-sitter-grammars wasm):
 *  - The import node is `import` (a NAMED node), NOT `import_header`. Its FQN is the
 *    child `qualified_identifier` whose `.text` is the dotted path.
 *  - A wildcard `import com.foo.*` parses with the `qualified_identifier` ALREADY equal
 *    to the package (`com.foo`); the `*` is a separate unnamed token. So the FQN text is
 *    the package as-is. v1 emits the package FQN as the symbol hint (documented below).
 *  - An aliased `import com.foo.Bar as B` keeps the `qualified_identifier` as the real
 *    FQN (`com.foo.Bar`); the alias is a trailing `identifier` child. The alias is
 *    IGNORED — the hint is the FQN.
 *  - `package_header` has a `qualified_identifier` child (NO `name` field); its `.text`
 *    is the package FQN, possibly absent (root package).
 *  - `class_declaration` (which ALSO covers `interface`!), `object_declaration`, and
 *    `function_declaration` carry a `name` field (an `identifier`). `property_declaration`
 *    and `type_alias` do NOT: a property's name sits under a `variable_declaration`
 *    child's `identifier`; a type alias's name is a direct `identifier` child.
 *
 * STAR IMPORTS: `import com.foo.*` emits the hint `com.foo.*` (the `*` kept as a marker the
 * resolver recognises). The resolver collapses it by owner exactly like Java's on-demand
 * import: the files declaring a direct top-level member of `com.foo` (or the classifier
 * `com.foo`, for a star import of an enum's entries / an object's members) → one owner
 * → one edge; zero or two or more owners → silence. It is never expanded into per-name edges.
 *
 * ONE JVM NAMESPACE: Kotlin declares into, and resolves against, the same namespace as Java
 * (symbol-table.ts), so an import of a Java class binds, and a Java import of a Kotlin class or
 * file facade binds. A file with a top-level function or property also declares its JVM FILE
 * FACADE (`<File>Kt`, or the `@file:JvmName` name): Kotlin source can never name a facade, so
 * that key is only ever matched by a Java consumer.
 *
 * LOCAL DECLARATIONS (inside a function body, lambda, `init` block, accessor, secondary
 * constructor, or object expression) have no FQN and are not importable: they are NOT keyed.
 *
 * PARSE RECOVERY: the shipped grammar predates Kotlin 2.2 and turns a when-guard, a multi-dollar string or a context-parameter clause into an ERROR that runs to the end of the file; it also reads some annotated top-level declarations of Kotlin 1.x (`@Keep annotation class X`, `@Keep const val X = 1`) as script statements, with no ERROR at all, and inside a class body it cuts a nested class from a primary constructor on the line below its header (an ERROR only when a parameter is `val` or `var`). Both walks go through `kotlinView` (kotlin-recover.ts), which blanks those forms, joins such a class to its constructor and re-parses, re-parses what is still damaged one top-level declaration at a time, reads a misread declaration from its leading tokens, and reports what it could not read. Unreadable parts become INCOMPLETENESS MARKERS: `<package>.*` (the file may declare anything in its package) and `<package>.<Type>+*` (some members of `Type` are unreadable). A marker never binds anything; the resolver uses it only to keep the ambiguity the unreadable declarations might have created (fail closed).
 *
 * stdlib / external imports (`kotlin.*`, `kotlinx.*`, `java.*`, AndroidX, third-party)
 * still emit a symbol hint here — silence is the SymbolTable's job (an FQN no in-repository
 * file declares resolves to undefined and is never flagged).
 *
 * INLINE FULLY-QUALIFIED TYPE references (`val x: app.dto.Req`, `: app.base.Base()`
 * supertype, `List<app.dto.Item>`) ARE emitted — as symbol hints, exactly like imports. A
 * fully-qualified type written without an import appears as a `user_type` whose leading
 * children are the dotted `identifier` segments. This node type occurs ONLY in TYPE
 * positions: an EXPRESSION-position dotted reference (`app.logging.Logger()`) parses as a
 * `navigation_expression` chain, never a `user_type`, so reading `user_type` captures type
 * references exclusively and never the member-access ambiguity. Only a MULTI-segment
 * user_type (≥2 dotted identifiers) is emitted — a bare `String` is import/same-package
 * resolved and stays silent. Resolution is the SymbolTable's distinct-file rule, so a name
 * that could bind two ways silences; an import-qualified nested ref (`Outer.Inner`, whose
 * `Outer` carries an import that already covers the edge) matches no package-qualified key
 * and stays silent — detection is additive recall with zero false positives. A type's
 * generic ARGUMENTS are nested `user_type`s and are emitted independently; the leading
 * segment collection stops at the first non-identifier child (the `type_arguments`).
 */

/** The FQN `qualified_identifier` child of an `import` node, as dotted text. A
 *  single-segment import is a bare `identifier` instead. Returns its `.text`. */
function importFqn(decl: Node): string | undefined {
  for (const child of decl.namedChildren) {
    if (child === null) continue;
    if (child.type === 'qualified_identifier' || child.type === 'identifier') {
      return child.text;
    }
  }
  return undefined;
}

/** The dotted FQN of a `user_type`: its LEADING `identifier` children joined by `.`,
 *  stopping at the first non-identifier child (a `type_arguments` generic list). Returns
 *  undefined for a single-segment type (`String`) — not a fully-qualified reference. */
function dottedUserType(node: Node): string | undefined {
  const segs: string[] = [];
  for (const c of node.namedChildren) {
    if (c === null) continue;
    if (c.type === 'identifier') segs.push(c.text);
    else break; // type_arguments / nested structure → stop the dotted prefix
  }
  return segs.length >= 2 ? segs.join('.') : undefined;
}

/** True when an `import` node is a star import (`import a.b.*`): the `*` is its own token. */
function isStarImport(decl: Node): boolean {
  for (const c of decl.children) {
    if (c !== null && !c.isNamed && c.type === '*') return true;
  }
  return false;
}

/** Walk every trustworthy root of a view, never descending into an ERROR subtree. */
function walkView(view: KotlinView, visit: (node: Node) => boolean | undefined): void {
  for (const root of view.roots) {
    walk(root, (node) => (node.type === 'ERROR' ? false : visit(node)));
  }
}

/** Walk every trustworthy root of a view like `walkView`, handing each visit the parent of its node (see `ParentOf`). A view's root is a whole tree's root or a top-level node of one, so its own parent is read from its tree instead of searched for: a damaged file has one root per clean top-level node, and `root.parent` on each would cost the square of their number. */
function walkViewWithParent(view: KotlinView, visit: (node: Node, parent: ParentOf) => boolean | undefined): void {
  for (const root of view.roots) {
    const parentOfRoot: ParentOf = () => {
      const top = root.tree.rootNode;
      return top.id === root.id ? null : top;
    };
    walkWithParent(root, (node, parent) => (node.type === 'ERROR' ? false : visit(node, parent)), parentOfRoot);
  }
}

/** Walk every trustworthy root of a view like `walkView`, handing each node the scope its ancestors made (see `walkScoped`). */
function walkViewScoped<S>(view: KotlinView, initial: S, visit: (node: Node, scope: S) => S | false | undefined): void {
  for (const root of view.roots) {
    walkScoped<S>(root, initial, (node, scope) => (node.type === 'ERROR' ? false : visit(node, scope)));
  }
}

/** What a declaration sits in, carried down the walk: whether a local scope (a function body, a lambda, a block...) is around it, and the names of the enclosing types joined by the reflection separator `+` (empty at the top level). */
interface Enclosing { readonly local: boolean; readonly chain: string }

const TOP_LEVEL: Enclosing = { local: false, chain: '' };

/** Run `fn` over the recovered view of `file`, releasing any tree the recovery made. */
function withView<T>(file: ParsedFile, fn: (view: KotlinView) => T): T {
  const view = kotlinView(file.tree, file.content, file.newParser);
  try {
    return fn(view);
  } finally {
    view.dispose();
  }
}

function uses(file: ParsedFile): DetectedDep[] {
  return withView(file, (view) => usesOf(view, lineReader(file.content)));
}

/** The package of a file: the qualified identifier of its last `package_header` outside every ERROR node (a damaged file can hold several), or '' for the root package. */
function packageOf(view: KotlinView): string {
  let pkg = '';
  for (const root of view.roots) {
    let end = -1;
    // The runtime searches the tree in one call. In document order, what starts before the end of the last node kept lies inside it.
    for (const node of root.descendantsOfType(['ERROR', 'package_header'])) {
      if (node.startIndex < end) continue;
      end = node.endIndex;
      if (node.type === 'ERROR') continue;
      const name = node.namedChildren.find((c) => c !== null && c.type === 'qualified_identifier');
      if (name) pkg = name.text;
    }
  }
  return pkg;
}

/** What the same-package binding needs to know of one file, read once. */
interface KotlinScope extends SamePackageScope {
  declared: Set<string>;
  imports: Map<string, string>;
  importedOther: Set<string>;
  onDemand: string[];
  /** Names the file binds as variables (properties, parameters, locals, lambda and catch parameters, enum entries). */
  variables: Set<string>;
}

/** Nodes whose own simple name is bound as a variable: the name is their first `identifier` child. */
const VARIABLE_NAME_OWNERS = new Set(['variable_declaration', 'parameter', 'class_parameter', 'catch_block', 'enum_entry']);

/** The declarations whose body brings the member types of their supertypes into scope. */
const SUPERTYPE_OWNERS = new Set(['class_declaration', 'object_declaration', 'companion_object', 'object_literal']);

/** The nodes that can carry `type_parameters`. */
const TYPE_PARAMETER_OWNERS = new Set(['class_declaration', 'function_declaration', 'property_declaration', 'type_alias']);

/** The scope of a file, or undefined when it gets no same-package group: the root package, or a file the recovery could not read in full (an unreadable declaration could shadow any name). */
function kotlinScope(view: KotlinView): KotlinScope | undefined {
  if (view.packageIncomplete || view.incompleteTypes.size > 0) return undefined;
  const pkg = packageOf(view);
  if (pkg === '') return undefined;
  const scope: KotlinScope = { pkg, declared: new Set(), imports: new Map(), importedOther: new Set(), onDemand: [], variables: new Set() };
  for (const d of view.lexical) scope.declared.add(d.name);
  walkView(view, (node) => {
    if (DECLARATION_TYPES.has(node.type)) {
      const name = declarationName(node);
      if (name !== undefined && name !== '') scope.declared.add(name);
    }
    if (VARIABLE_NAME_OWNERS.has(node.type)) {
      const name = firstIdentifier(node);
      if (name !== undefined) scope.variables.add(name);
    } else if (node.type === 'lambda_parameters') {
      for (const c of node.namedChildren) {
        if (c?.type === 'identifier') scope.variables.add(c.text);
      }
    } else if (node.type === 'import' && node.isNamed) {
      const fqn = importFqn(node);
      if (fqn === undefined) return false;
      if (isStarImport(node)) scope.onDemand.push(fqn);
      else {
        const alias = node.namedChildren.filter((c) => c?.type === 'identifier').at(-1)?.text;
        scope.imports.set(alias ?? fqn.slice(fqn.lastIndexOf('.') + 1), fqn);
      }
      return false;
    }
    return undefined;
  });
  return scope;
}

/** The dotted name of a supertype (a `user_type`, a constructor invocation of one, or the type of a `by` delegation). */
function supertypeName(spec: Node): string | undefined {
  const t = spec.type === 'user_type' ? spec : spec.namedChildren.find((c) => c?.type === 'user_type');
  if (t === undefined || t === null) return undefined;
  const segs: string[] = [];
  for (const c of t.namedChildren) {
    if (c === null || c.type !== 'identifier') break;
    segs.push(c.text);
  }
  return segs.length === 0 ? undefined : segs.join('.');
}

/** The supertype names a declaration lists (`class C : Base(), Face`, `object : Base()`). */
function supertypeNames(decl: Node): string[] {
  const out: string[] = [];
  for (const list of decl.namedChildren) {
    if (list?.type !== 'delegation_specifiers') continue;
    for (const member of list.namedChildren) {
      const spec = member?.namedChild(0);
      const name = spec === null || spec === undefined ? undefined : supertypeName(spec);
      if (name !== undefined) out.push(name);
    }
  }
  return out;
}

/** The names a `type_parameters` child of `decl` declares. */
function kotlinTypeParameters(decl: Node): Set<string> {
  const out = new Set<string>();
  for (const tps of decl.namedChildren) {
    if (tps?.type !== 'type_parameters') continue;
    for (const tp of tps.namedChildren) {
      const name = tp?.namedChildren.find((c) => c?.type === 'identifier')?.text;
      if (name !== undefined) out.add(name);
    }
  }
  return out;
}

/** The candidate group for a simple name at `node` (see the file doc comment), or undefined. */
function samePackageCandidates(scope: KotlinScope, name: string, around: AroundScope): TargetHint[] | undefined {
  const supertypeLists: string[][] = [];
  for (let t = around.typeParameters; t !== null; t = t.outer) if (t.names.has(name)) return undefined;
  for (let s = around.supertypes; s !== null; s = s.outer) supertypeLists.push(s.names);
  const group = samePackageGroup(scope, name, supertypeLists);
  // Kotlin's default imports come after the package: their reading binds only a repository that declares that package, and otherwise says the name is the standard library's.
  const implicit = defaultImport('kotlin', name);
  if (group !== undefined && implicit !== undefined) group.push({ kind: 'symbol', symbolKey: implicit });
  return group;
}

/**
 * What the declarations around a node say about the simple names written in it, carried down the walk instead of read by climbing from each node: `typeParameters` links the type parameters of every enclosing declaration that declares some, `supertypes` the supertype names of every enclosing type body (innermost first), and `entering` the declaration whose children are being entered, so that its supertypes count for the child that is a body and for no other.
 */
interface AroundScope {
  readonly typeParameters: { readonly names: Set<string>; readonly outer: AroundScope['typeParameters'] } | null;
  readonly supertypes: { readonly names: string[]; readonly outer: AroundScope['supertypes'] } | null;
  readonly entering: Node | null;
}

const OUTSIDE: AroundScope = { typeParameters: null, supertypes: null, entering: null };

/** The scope around every node the view's walkers visit, by node id. */
function aroundScopes(view: KotlinView): Map<number, AroundScope> {
  return indexScopes<AroundScope>(
    view.roots,
    OUTSIDE,
    (node, seen) => {
      const names = TYPE_PARAMETER_OWNERS.has(node.type) ? kotlinTypeParameters(node) : undefined;
      const declares = names !== undefined && names.size > 0;
      const entering = SUPERTYPE_OWNERS.has(node.type) ? node : null;
      if (!declares && entering === null) return undefined;
      return { typeParameters: names !== undefined && declares ? { names, outer: seen.typeParameters } : seen.typeParameters, supertypes: seen.supertypes, entering };
    },
    (node, inherited) => {
      if (inherited.entering === null) return inherited;
      // The declaration's supertypes reach only what is inside its body.
      const supertypes = node.type === 'class_body' || node.type === 'enum_class_body' ? { names: supertypeNames(inherited.entering), outer: inherited.supertypes } : inherited.supertypes;
      return { typeParameters: inherited.typeParameters, supertypes, entering: null };
    },
    (node) => node.type === 'ERROR',
  );
}

function usesOf(view: KotlinView, lineOf: LineOf): DetectedDep[] {
  const out: DetectedDep[] = [];
  const seen = new Set<string>();
  const scope = kotlinScope(view);
  const scopes = scope === undefined ? new Map<number, AroundScope>() : aroundScopes(view);

  // Same-package references (no import): one ordered candidate group per simple name and line.
  const seenGroups = new Set<string>();
  const emitSamePackage = (name: string, node: Node): void => {
    if (scope === undefined || name === '') return;
    const candidates = samePackageCandidates(scope, name, scopes.get(node.id)!);
    if (candidates === undefined) return;
    const line = lineOf(node);
    const dedupKey = `${candidates.map((c) => (c.kind === 'symbol' ? c.symbolKey : '')).join('|')} ${line}`;
    if (seenGroups.has(dedupKey)) return;
    seenGroups.add(dedupKey);
    out.push({ candidates, kind: 'type-ref', line });
  };

  const emit = (symbolKey: string | undefined, node: Node, kind: 'import' | 'type-ref' = 'import'): void => {
    if (symbolKey === undefined || symbolKey === '') return;
    const line = lineOf(node);
    const dedupKey = `${symbolKey} ${line}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    out.push(single({ kind: 'symbol', symbolKey }, kind, line));
  };

  walkViewWithParent(view, (node, parent) => {
    // Inline FQN type reference: a multi-segment `user_type` (type position only — an
    // expression-position dotted reference is a navigation_expression, never a user_type).
    if (node.type === 'user_type') {
      emit(dottedUserType(node), node, 'type-ref');
      // The leftmost simple name is a type of the package; the leading segment of a dotted name is a package unless it is capitalised.
      const head = node.namedChild(0);
      if (head?.type === 'identifier' && (node.namedChild(1)?.type !== 'identifier' || isCapitalised(head.text))) emitSamePackage(head.text, head);
      return undefined;
    }
    // A capitalised receiver or callee: `Foo.make()`, `Foo::class`, `Foo(...)`. A variable of that name obscures it.
    if (node.type === 'identifier') {
      const p = parent();
      if (p !== null && (p.type === 'navigation_expression' || p.type === 'call_expression') && p.namedChild(0)?.id === node.id && isCapitalised(node.text) && scope !== undefined && !scope.variables.has(node.text)) {
        emitSamePackage(node.text, node);
      }
      return undefined;
    }

    // Match the NAMED `import` node, never the bare `import` keyword token.
    if (node.type !== 'import' || !node.isNamed) return undefined;
    // The FQN is the qualified_identifier text. For a star import the text is the package
    // (the `*` is a separate token), emitted as `<package>.*` so the resolver collapses it by
    // owner; for an alias the trailing identifier (the `as B` binding) is a separate child and
    // is NOT returned by importFqn — so the FQN is emitted unchanged.
    const fqn = importFqn(node);
    emit(fqn !== undefined && isStarImport(node) ? `${fqn}.*` : fqn, node);
    return undefined;
  });

  return out;
}

/** The simple name an `import`/`package`-bearing declaration defines, or undefined.
 *  `class`/`interface`/`object`/`function` carry a `name` field; a `property` nests it
 *  under `variable_declaration`; a `type_alias` exposes a direct `identifier` child. */
function declarationName(node: Node): string | undefined {
  const nameField = node.childForFieldName('name');
  if (nameField !== null) return nameField.text;

  if (node.type === 'property_declaration') {
    // `val x = ...` → variable_declaration → identifier. (A multi_variable_declaration
    // destructures; v1 indexes only the single-name form, the common top-level case.)
    for (const c of node.namedChildren) {
      if (c !== null && c.type === 'variable_declaration') {
        const id = firstIdentifier(c);
        if (id !== undefined) return id;
      }
    }
    return undefined;
  }

  if (node.type === 'type_alias') {
    // `typealias Money = Long` → first named identifier child is the alias name.
    return firstIdentifier(node);
  }

  return undefined;
}

/** The text of the first named `identifier` descendant child of `node` (shallow). */
function firstIdentifier(node: Node): string | undefined {
  for (const c of node.namedChildren) {
    if (c !== null && c.type === 'identifier') return c.text;
  }
  return undefined;
}

const DECLARATION_TYPES = new Set([
  'class_declaration', // covers both `class` and `interface`
  'object_declaration',
  'function_declaration',
  'property_declaration',
  'type_alias',
]);

/** The classifier nodes a nested declaration can sit INSIDE — its enclosing-type chain.
 *  `class`/`interface` (`class_declaration`), `object` (`object_declaration`), and a
 *  `companion object` (`companion_object`, whose JVM/source name is `Companion`). A
 *  `function_declaration` is NEVER an enclosing TYPE (a local class inside a function is not
 *  importable from outside), so it is excluded from the chain. */
const ENCLOSING_TYPE_TYPES = new Set([
  'class_declaration',
  'object_declaration',
  'companion_object',
]);

/** Ancestors that make a declaration LOCAL (no FQN, not importable): a function body, a
 *  lambda or anonymous function, an `init` block, an accessor, a secondary constructor, an
 *  object expression, or any statement block / control-structure body. */
const LOCAL_SCOPE_TYPES = new Set([
  'function_body',
  'lambda_literal',
  'anonymous_function',
  'anonymous_initializer',
  'getter',
  'setter',
  'secondary_constructor',
  'object_literal',
  'block',
  'control_structure_body',
  'when_entry',
  'catch_block',
  'finally_block',
]);


/** The JVM file-facade class name of a `.kt` file: the `@file:JvmName("…")` argument when
 *  present, else the file name (without `.kt`, non-identifier characters as `_`, first letter
 *  upper-cased) + `Kt`. Undefined for a script (`.kts`), which compiles to a script class. */
function facadeName(file: ParsedFile, view: KotlinView): string | undefined {
  if (!file.path.endsWith('.kt')) return undefined;
  let jvmName: string | undefined;
  walkView(view, (node) => {
    if (jvmName !== undefined) return false;
    if (node.type !== 'file_annotation') return node.type === 'source_file' ? undefined : false;
    const inv = node.namedChildren.find((c) => c?.type === 'constructor_invocation');
    const typeName = inv?.namedChildren.find((c) => c?.type === 'user_type')?.text;
    if (typeName !== 'JvmName' && typeName !== 'kotlin.jvm.JvmName') return false;
    const str = inv?.descendantsOfType('string_content')[0]?.text;
    if (str !== undefined && str !== '') jvmName = str;
    return false;
  });
  if (jvmName !== undefined) return jvmName;
  const base = file.path.slice(file.path.lastIndexOf('/') + 1, -'.kt'.length).replace(/[^A-Za-z0-9_$]/g, '_');
  if (base === '') return undefined;
  const safe = /^[0-9]/.test(base) ? `_${base}` : base;
  return `${safe[0].toUpperCase()}${safe.slice(1)}Kt`;
}

const COMMENT_TYPES = new Set(['line_comment', 'block_comment']);

/**
 * The first of the annotations the grammar split off a top-level declaration, undefined when it split none. Depending on what precedes it in the file, and not on the declaration itself (the same text splits after exactly one declaration and not after none or two), the shipped grammar reads `@OptIn(X::class)` on the line above a declaration as a script statement, `@OptIn` annotating the parenthesized `(X::class)`, and the declaration as starting on the line below, with no ERROR; stacked annotation lines can each become such a statement, with comments between them and the declaration. Everywhere else it reads one annotated declaration starting at its first annotation, as Kotlin does. Only parentheses that can be the arguments of the annotation before them count: `@Suppress("x") (y)`, `@Suppress("x") run()`, `@Suppress("x") { y }` and `lbl@ (y)` are real statements, and the grammar reads them so at every depth.
 */
function splitAnnotations(node: Node): Node | undefined {
  if (node.parent?.type !== 'source_file') return undefined;
  let first: Node | undefined;
  for (let prev = node.previousSibling; prev !== null; prev = prev.previousSibling) {
    if (COMMENT_TYPES.has(prev.type)) continue;
    if (prev.type !== 'annotated_expression' || !onlyAnnotations(prev)) break;
    first = prev;
  }
  return first;
}

/** The grammar nests one annotation per `annotated_expression`, a comment after it included: `@A // c` over `@B(x)` is `@A` over `@B` over `(x)`. */
function onlyAnnotations(node: Node): boolean {
  const [annotation, operand] = node.namedChildren.filter((c) => c !== null && !COMMENT_TYPES.has(c.type));
  if (operand?.type === 'annotated_expression') return onlyAnnotations(operand);
  return operand?.type === 'parenthesized_expression' && !annotation?.namedChildren.some((c) => c?.type === 'constructor_invocation');
}

/**
 * The FULLY-QUALIFIED symbol keys this file DEFINES. Reads the file's `package_header`
 * (the package FQN, possibly empty for a root-package / `.kts` file), then for each
 * declaration (top-level AND nested) emits `<package>.<TypeKey>`, or just `<TypeKey>` when
 * the package is empty.
 *
 * `<TypeKey>` is the enclosing-TYPE chain joined to the declaration's own simple name by the
 * reflection separator `+`: a top-level `Order` is `Order`; a nested `Inner` inside `Outer`
 * is `Outer+Inner`; a member of a `companion object` is `Outer+Companion+member`. A NESTED
 * declaration emits ONLY its `+` key — NEVER also the bare `<package>.<SimpleName>`. Keying
 * a nested type flat (the v1 bug) manufactured a phantom top-level FQN: a `class Outer { class
 * Inner }` produced `<package>.Inner`, which a consumer's `import <package>.Inner` (in Kotlin
 * that names a TOP-LEVEL type, never the nested `Outer.Inner`) would mis-bind to this file —
 * a false positive — or which would collide with a real top-level `<package>.Inner` in another
 * node and silence its legitimate edge. The `+` key lives in a string space disjoint from the
 * dot-only namespace, so it cannot collide; a use of `import <package>.Outer.Inner` resolves
 * to it through the resolver's guarded `+`-boundary split (`Outer` is a declared type → split
 * to `<package>.Outer+Inner`).
 *
 * These keys feed the shared SymbolTable; a use's import FQN resolves against them.
 */
function declarations(file: ParsedFile): DeclaredSymbol[] {
  return withView(file, (view) => declarationsOf(file, view));
}

function declarationsOf(file: ParsedFile, view: KotlinView): DeclaredSymbol[] {
  const out: DeclaredSymbol[] = [];
  const seen = new Set<string>();
  const lineOf = lineReader(file.content);
  const add = (symbolKey: string, line: number): void => {
    if (seen.has(symbolKey)) return;
    seen.add(symbolKey);
    out.push({ symbolKey, line });
  };

  const pkg = packageOf(view);

  const qualify = (typeKey: string): string => (pkg === '' ? typeKey : `${pkg}.${typeKey}`);
  let topLevelCallable = false;
  walkViewScoped<Enclosing>(view, TOP_LEVEL, (node, enclosing) => {
    // What the children of this node sit in: a local scope (no FQN, not importable), and the enclosing-TYPE chain.
    let below: Enclosing | undefined;
    if (LOCAL_SCOPE_TYPES.has(node.type) && !enclosing.local) below = { local: true, chain: enclosing.chain };
    if (ENCLOSING_TYPE_TYPES.has(node.type)) {
      // A `companion object` has no `name` field — its canonical name is `Companion`.
      const typeName = node.type === 'companion_object' ? 'Companion' : node.childForFieldName('name')?.text;
      if (typeName !== undefined && typeName !== '') {
        const outer = below ?? enclosing;
        below = { local: outer.local, chain: outer.chain === '' ? typeName : `${outer.chain}+${typeName}` };
      }
    }
    if (!DECLARATION_TYPES.has(node.type) || enclosing.local) return below;
    const name = declarationName(node);
    if (name === undefined || name === '') return below;
    if (enclosing.chain === '' && (node.type === 'function_declaration' || node.type === 'property_declaration')) {
      topLevelCallable = true;
    }
    add(qualify(enclosing.chain === '' ? name : `${enclosing.chain}+${name}`), lineOf(splitAnnotations(node) ?? node));
    return below;
  });

  // Declarations read only from a damaged declaration's leading tokens, and the markers for
  // what could not be read at all (see the file doc comment, PARSE RECOVERY).
  for (const d of view.lexical) {
    if (d.kind === 'callable') topLevelCallable = true;
    add(qualify(d.name), lineOf(d.at));
  }
  for (const typeName of view.incompleteTypes) add(qualify(`${typeName}+*`), 1);
  if (view.packageIncomplete) add(qualify('*'), 1);

  if (topLevelCallable) {
    const facade = facadeName(file, view);
    if (facade !== undefined) add(qualify(facade), 1);
  }
  return out;
}

export const kotlinExtractor: DependencyExtractor = {
  languages: new Set(['kotlin']),
  rev: 12,
  declarations,
  uses,
};
