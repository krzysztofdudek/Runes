import { walkScoped, walkWithParent } from './scope-walk.mjs';
import { lineReader } from './lines.mjs';
/**
 * C# dependency extractor — the HARDEST language, and the design's poster child for
 * SymbolTable resolution.
 *
 * WHY A SYMBOL TABLE (and why it is harder than every imports-only language): C# has
 * NO file-level import that names a file. A `using Foo.Bar;` names a NAMESPACE, and a
 * namespace is a symbol that spans arbitrarily many files in arbitrarily many
 * directories (one file may declare several namespaces; one namespace may be split
 * across the tree). There is no compile-time file→file edge in the syntax. The
 * dependency EDGE therefore comes from a SYMBOL USE — a type reference, a `new`, a base
 * type, a qualified name — resolved to a fully-qualified name (FQN) and looked up in the
 * shared SymbolTable.
 *
 * THE MODEL (mirrors kotlin.ts: declarations build FQN keys, uses emit `{kind:'symbol'}`
 * hints, NO resolve-path branch):
 *
 *  - declarations(file): each TYPE's FQN. The enclosing namespace is read from the
 *    ancestor chain — a `namespace_declaration` (block `namespace Foo { }`) or a
 *    `file_scoped_namespace_declaration` (`namespace Foo.Bar;`), with nested namespaces
 *    concatenated. For each class/interface/struct/record/enum declaration, emit
 *    `<namespace>.<TypeChain>`, where `<TypeChain>` is the enclosing-TYPE chain joined by
 *    the .NET reflection separator `+` and ending in the type's own simple name: a
 *    top-level type is `App.Type`, a nested `Inner` in `Outer` is `App.Outer+Inner`, a
 *    file-scope nested type is `Outer+Inner`. A nested type emits ONLY its `+` key, never
 *    also the bare simple name — that removes the collision that would otherwise let a
 *    nested `Inner` silence a legitimate top-level `App.Inner`. These populate the shared
 *    SymbolTable as FQN→file. Separator isolation: nested keys use `+`, namespace boundaries
 *    use `.`, so a dot-only use candidate never accidentally matches a `+` key.
 *
 *  - uses(file): build the file's USING SCOPE first — the set of namespace prefixes from
 *    each PLAIN `using Foo.Bar;` and `global using Foo.Bar;` (D6: a `using_directive` with no
 *    `static` token child and no `name` field), plus an ALIAS map from `using Alias = Foo.Bar;`
 *    (D6: the `name` field carries the alias; the `qualified_name` sibling is the aliased FQN).
 *    `using static X;` (a `static` token child) is SKIPPED — it imports a type's static MEMBERS,
 *    not a namespace. A `global using Foo.Bar;` applies to every file of its PROJECT (R5, M6):
 *    the consumer's relation pass groups the files by nearest `.csproj` (csharp-project.ts), aggregates each project's
 *    global-using prefixes — plus its MSBuild `<Using>` items and SDK implicit usings — and
 *    injects them into each file's `uses(file, { projectGlobalUsings })` as the lowest using tier. Then, for each type reference (detected across every syntactic
 *    type position — base/`new`, field/property/parameter/return/local types, generic base names
 *    and type arguments, the type arguments of a generic METHOD call (`services.AddScoped<IFoo, Foo>()`, `Resolve<Ctx>()`; never the method name), member-access receivers through a type name (`Guard.NotNull()`), attributes `[Foo]`/`[FooAttribute]` (a generic one by its name without type arguments, `[A.Gen<T>]` as `A.Gen`, and one after a using alias, `[S::Foo]`, in the aliased namespace), generic constraints, `typeof`/`is`/`as`/
 *    cast operands, tuple/array/nullable element types (a named tuple type argument the grammar misreads as comparisons included), the element type of `new T[n]` and `stackalloc T[n]`, an explicitly typed `foreach (T x in …)`, a declaration expression (`out T x`, `(T a, U b) = …`), and a C#12 alias RHS's embedded named
 *    types), build ONE ORDERED candidate group in C# name-binding order (nearest scope first,
 *    the compilation unit's usings LAST), and emit it as a single `DetectedDep`:
 *      [nested types of the enclosing types]          ← `<ns>.<Outer>+<Name>`, innermost type first (§7.6.1)
 *        ++ [alias-expansion?]                         ← leftmost segment is a local alias
 *        ++ [enclosing-namespace chain innermost→outermost]
 *        ++ [verbatim / bare top-level]                ← the global namespace's own member
 *        ++ [using-prefix block, code-point sorted]    ← the compilation unit's usings: ONE binding level (CS0104 set), farthest, last (C# spec §7.8.1 reads a namespace's members before the usings of its declaration, and the compilation unit declares the global namespace)
 *    The per-reference resolver (the consumer's relation pass) walks this group and takes the FIRST candidate
 *    that binds to a UNIQUE mapped definition — that IS the binding; it emits at most one
 *    edge and STOPS, never reaching a farther candidate. A nearer candidate that is
 *    present-but-ambiguous SILENCES the whole group rather than leaking to the verbatim
 *    top-level interpretation. The verbatim form therefore only binds when nothing nearer does
 *    — which closes the decisive C# false positive (a partially-qualified ref whose verbatim
 *    top-level reading coincides with another node's same-named type). Three C# lookup rules are
 *    encoded as hint metadata, invisible to the group's display shape (which reads only the
 *    candidate's `symbolKey`):
 *      • the using-prefix candidates form ONE CS0104 SET (R9): classification resolves the union
 *        of all using expansions; 2+ distinct files → ambiguous → silence (two imports each
 *        defining the same simple name is a real C# ambiguity, never an arbitrary pick).
 *      • a using-prefix candidate on a MULTI-segment ref is `nestedOnly` (R4): `using A;` + `B.T`
 *        may bind the nested type `A.B+T` (B a type, T nested) but NEVER the dotted `A.B.T`
 *        (B a sub-namespace) — `using A;` imports the TYPES of exactly A, not A's namespaces.
 *      • the alias candidate carries a CO-DEFINITION set (R8): the alias target competes with a
 *        same-named enclosing-ns member; 2+ resolving → ambiguous → silence.
 *    A `global::`-rooted name (R12), a single name (`global::Settings`) as much as a dotted one, in a type position, an attribute (`[global::A.Foo]`, both of its readings) or as the receiver of a member access (`global::Guard.NotNull(o)`, every prefix), is stripped and resolved from the root as its sole candidate (a `global::Program` then falls back to the implicit `Program`);
 *    a non-`global` extern/using alias (`Lib::A.B`) is left intact (its `::` text cannot collide
 *    with a dot-only key → R13 silence-by-luck). Nested-type recovery is centralized in the
 *    resolver: for any dotted candidate it also tries the guarded `+`-boundary split (split
 *    `s1..sk + '+' + s_{k+1}..sn` only when `s1..sk` is a declared TYPE), so a use of
 *    `Outer.Inner` resolves to the `Outer+Inner` declaration key.
 *
 * SILENCE-ON-DOUBT (D8 — no waiver; a false positive blocks CI with no escape). All of
 * the following stay silent here, by construction:
 *   - reflection (`Type.GetType`, `Activator.CreateInstance`) / source generators — they surface no resolvable qualified type, so any candidate FQN they do emit resolves to nothing. (Two forms are NOT dynamic: an extension-method call, which C# binds at compile time through the namespaces in scope, so it resolves against the `<ns>.<Name>()` extension keys — see `extensionKey`; and DI registration or service location such as `AddScoped<IFoo, Foo>()`, whose type arguments the compiler binds like any other type reference. Only what the container hands out at run time stays invisible.)
 *   - `using static X;` — skipped (no namespace prefix recorded).
 *   - a bare name that equals a type parameter in scope (`T x;`, `GetRequiredService<T>()` inside `M<T>()`, `Entity` inside `class Repository<Entity>`) — it names the type parameter, never a same-named type of the repository (`isTypeParameterInScope`).
 *   - IMPLICIT / SDK `global using`s — read from the project file when `<ImplicitUsings>` is on,
 *     but they name external namespaces, so a bare name they qualify resolves to nothing unless
 *     the repository declares it there → SILENCE. (DECLARED `global using`s are aggregated per
 *     project per R5 above.)
 *   - external-assembly / BCL types (System.*, Microsoft.*) — emit candidate FQNs, but
 *     they resolve to no in-repository file → never flagged.
 *   - any reference that does not resolve to exactly one mapped file (zero or ≥2 matches across
 *     its candidate group) → silence.
 *
 * NO resolve-path branch: symbol hints route through the table; `makeResolvePathToFile`
 * returns undefined for csharp.
 *
 * v1 SCOPE = EXISTENCE. The edge is the TYPE DEPENDENCY (the symbol use). Method-call
 * relation-TYPE classification (calls vs uses vs extends) is deferred — this extractor
 * only establishes that a dependency on another node's type exists.
 *
 * D6 PROBE (verified against the shipped tree-sitter-c_sharp wasm by parsing samples):
 *   - using_directive: PLAIN `using Foo.Bar;` → `using` token + `qualified_name` child
 *     (or a single `identifier` child for a one-segment namespace), no `name` field.
 *     `using static X;` → an anonymous `static` token child present. `global using ...;`
 *     → an anonymous `global` token child. Alias `using Gw = Foo.Bar;` → `name` FIELD =
 *     identifier `Gw`, plus the aliased `qualified_name`/`identifier` sibling.
 *   - file_scoped_namespace_declaration: `name` field = qualified_name|identifier whose
 *     `.text` is the namespace FQN.
 *   - namespace_declaration (block): `name` field + `body=declaration_list`; nests.
 *   - class/interface/struct/record/enum _declaration: `name` field = identifier.
 *   - base_list: a CHILD (not a field) of the type decl; its namedChildren are the base
 *     types ({qualified_name, identifier, generic_name, primary_constructor_base_type}).
 *   - object_creation_expression: `type` field = identifier (bare) | qualified_name | …
 */
const TYPE_DECLARATION_TYPES = new Set([
    'class_declaration',
    'interface_declaration',
    'struct_declaration',
    'record_declaration',
    'record_struct_declaration',
    'enum_declaration',
]);
/** The declarations that publish a type key: the type declarations and the delegate, which declares a type (C# spec §21) but has no body, so it never holds a member or a nested type and takes no part in the scopes the walk carries. */
const TYPE_KEY_DECLARATION_TYPES = new Set([...TYPE_DECLARATION_TYPES, 'delegate_declaration']);
/**
 * The file-scoped namespace FQN (`namespace Foo.Bar;`), or '' if the file has none.
 *
 * D6 GOTCHA: a `file_scoped_namespace_declaration` does NOT nest the type declarations
 * as its children — the types are SIBLINGS in the `compilation_unit`. (C# allows at most
 * one file-scoped namespace, and it cannot mix with block namespaces at top level.) So
 * the ancestor walk in `blockNamespace()` cannot see it; it must be read off the
 * compilation unit once and prefixed onto every type's namespace.
 */
function fileScopedNamespace(root) {
    let ns = '';
    // At most one; one inside another is not read.
    for (const node of outermostOfType(root, 'file_scoped_namespace_declaration')) {
        const nameField = node.childForFieldName('name');
        if (nameField !== null && nameField.text !== '')
            ns = nameField.text;
    }
    return ns;
}
/**
 * The nodes of type `type` at or below `root`, in document order, leaving out any that sits inside another of them: the nodes a `walk` that does not descend into such a node visits. The runtime finds them in one call, where a walk asks for the type of every node of the file one call at a time. For a type whose nodes are never empty (each holds a token of the file, as a using directive and a namespace declaration do): the runtime's search passes over an empty node at the start of the file, and an empty node at the end of another cannot be told from one just after it.
 */
export function outermostOfType(root, type) {
    const out = [];
    let end = -1;
    for (const node of root.descendantsOfType(type)) {
        // In document order, a node that starts before the end of the last one kept lies inside it.
        if (node.startIndex < end)
            continue;
        out.push(node);
        end = node.endIndex;
    }
    return out;
}
const TOP_SCOPE = { ns: null, chain: '', bodyChain: '', typeDecl: null, fileLocal: false, tp: null, tpSkip: undefined, nameof: false, extBelow: false, access: null, tuple: null, near: null };
/** The scope the node is read in: its parent's scope, except that an attribute list of a declaration does not see that declaration's type parameters. */
function csSeen(node, inherited) {
    if (inherited.tpSkip === undefined)
        return inherited;
    return { ...inherited, tp: node.type === 'attribute_list' ? inherited.tpSkip : inherited.tp, tpSkip: undefined };
}
/** The scope the children of `node` inherit, or undefined when it is `own`. */
function csBelow(node, own, parentOf) {
    const type = node.type;
    let { ns, chain, bodyChain, typeDecl, fileLocal, tp, nameof, extBelow } = own;
    let tpSkip;
    let changed = false;
    if (type === 'namespace_declaration') {
        const name = node.childForFieldName('name')?.text ?? '';
        const outerJoined = own.ns?.joined ?? '';
        ns = { decl: node, joined: name === '' ? outerJoined : outerJoined === '' ? name : `${outerJoined}.${name}`, outer: own.ns };
        changed = true;
    }
    if (TYPE_DECLARATION_TYPES.has(type)) {
        const name = declaredTypeName(node);
        if (name !== '')
            chain = chain === '' ? name : `${chain}+${name}`;
        fileLocal = own.fileLocal || hasFileModifier(node);
        typeDecl = { node, nested: own.typeDecl !== null, fileLocal, seen: typeSeen(node, own.typeDecl) };
        extBelow = false;
        changed = true;
    }
    // The body of a type declaration (`declaration_list`, or an enum's member list): only inside it are the type's members, its nested types included, in scope.
    if (type === 'declaration_list' || type === 'enum_member_declaration_list') {
        const parent = parentOf();
        if (parent !== null && TYPE_DECLARATION_TYPES.has(parent.type)) {
            bodyChain = chain;
            changed = true;
        }
    }
    if (type === 'extension_declaration') {
        extBelow = true;
        changed = true;
    }
    if (TYPE_PARAMETER_OWNERS.has(type)) {
        const names = typeParameterNames(node);
        if (names.size > 0)
            tp = { names, outer: own.tp };
        tpSkip = own.tp;
        changed = true;
    }
    if (type === 'invocation_expression') {
        const fn = node.childForFieldName('function');
        if (fn !== null && fn.type === 'identifier' && fn.text === 'nameof') {
            nameof = true;
            changed = true;
        }
    }
    const access = type === 'member_access_expression' ? { node, outer: own.access } : null;
    let tuple = null;
    if (type === 'tuple_expression') {
        const above = parentOf();
        tuple = own.tuple?.stage === 'arg' ? { stage: 'tuple', root: own.tuple.root, rootParent: own.tuple.rootParent, self: node, selfParent: above } : { stage: 'tuple', root: node, rootParent: above, self: node, selfParent: above };
    }
    else if (own.tuple?.stage === 'tuple')
        tuple = { ...own.tuple, stage: type === 'argument' ? 'arg' : 'child' };
    let near = null;
    if (TYPE_DECLARATION_TYPES.has(type))
        near = { stage: 'child', type: node };
    else if (own.near?.stage === 'child')
        near = { stage: 'member', type: own.near.type };
    else if (own.near?.stage === 'member' && type === 'constructor_declaration' && node.childForFieldName('name')?.text === 'extension')
        near = { stage: 'ctorChild', type: own.near.type };
    else if (own.near?.stage === 'ctorChild')
        near = { stage: 'ctorGrandchild', type: own.near.type };
    if (access !== null || own.access !== null || tuple !== null || own.tuple !== null || near !== null || own.near !== null)
        changed = true;
    return changed ? { ns, chain, bodyChain, typeDecl, fileLocal, tp, tpSkip, nameof, extBelow, access, tuple, near } : undefined;
}
/** The names the `type_parameter_list` of a declaration declares (none when it has no list). */
function typeParameterNames(decl) {
    const names = new Set();
    for (const list of decl.namedChildren) {
        if (list === null || list.type !== 'type_parameter_list')
            continue;
        for (const tp of list.namedChildren) {
            const name = tp?.childForFieldName('name')?.text;
            if (name !== undefined)
                names.add(name);
        }
        break;
    }
    return names;
}
/** Walk the tree with the scope of every node (see `CsScope`); a visitor that returns `false` skips the children of the node it was given. */
function walkCs(root, visit) {
    walkScoped(root, TOP_SCOPE, (node, inherited, parentOf) => {
        const own = csSeen(node, inherited);
        if (visit(node, own, parentOf) === false)
            return false;
        return csBelow(node, own, parentOf) ?? (own === inherited ? undefined : own);
    });
}
/** The dotted BLOCK-namespace prefix of a scope. Nested `namespace A { namespace B { } }` concatenates outermost-first → "A.B". Empty when there is no block namespace around (the type may still sit in a file-scoped namespace). */
function blockNamespace(scope) {
    return scope.ns?.joined ?? '';
}
/** True when a `*_declaration` node carries the C#11 `file` modifier — a child `modifier`
 *  node whose text is the keyword `file`. A `file`-modified type is visible ONLY inside its
 *  declaring source file (it cannot be referenced cross-file, and two different files may each
 *  declare an unrelated same-named `file` type). */
function hasFileModifier(node) {
    for (const c of node.children) {
        if (c !== null && c.type === 'modifier' && c.text === 'file')
            return true;
    }
    return false;
}
/** True when `node` is a `file`-local type OR is nested (at any depth) inside a `file`-local
 *  type. A type unreachable across files because an enclosing type is `file`-local must also be
 *  withheld from the cross-file index — a nested type of a `file` type cannot escape the file. */
function isFileLocalType(node, scope) {
    return scope.fileLocal || (TYPE_KEY_DECLARATION_TYPES.has(node.type) && hasFileModifier(node));
}
/**
 * The symbol key of an EXTENSION METHOD named `name` declared in namespace `ns`: `<ns>.<name>()`
 * (`<name>()` in the global namespace). C# binds an extension-method call `x.Name()` by the
 * method NAME among the extension methods of the namespaces in scope (the enclosing namespaces
 * and the imported ones) — the declaring static class is not part of the lookup, so it is not
 * part of the key. The trailing `()` puts these keys in a string space no type key or type-use
 * candidate can ever produce (a type name never contains parentheses), so an extension key can
 * never be mistaken for, or silence, a type.
 */
function extensionKey(ns, name) {
    return ns === '' ? `${name}()` : `${ns}.${name}()`;
}
/**
 * The symbol key of an extension method `name` in its static class `classKey` (the class's own type key, `<ns>.<Class>`): `<ns>.<Class>#<name>()`. A `using static` directive imports the extension methods of the one class it names, which the namespace's key (`extensionKey`) cannot tell from those of the other classes of the namespace. The `#` is in no C# name, so no namespace can spell this key, whatever a repository calls its namespaces and classes.
 */
function classExtensionKey(classKey, name) {
    return `${classKey}#${name}()`;
}
/**
 * The head of the key that records the shapes of the extension methods one file declares under the extension key `key` (`extensionKey`, `classExtensionKey`): `shapes:<key>`. The file declares `shapes:<key>\t<value>` once, the value listing the shape of each such method (`methodShape`, without the receiver) joined by spaces, a shape led by `-` for a method only its own assembly sees (`assemblyOnlyExtension`) and led by `~` for a private one, which only the file that declares it sees (`privateExtension`). A shape ends with `|` and the written type of the method's receiver (`receiverEntry`) where the method declares one a record can hold, so a call whose receiver's type is written can tell the methods of one name apart by the receiver they take. A call binds an extension method only when the method can take its arguments, so a reading of the key binds nothing where no shape of its definers takes the call (`shapeTakes`); a definer that declares no such record takes any call.
 */
export function extensionShapesKey(key) {
    return `shapes:${key}`;
}
/**
 * The symbol key of the class the compiler synthesizes for a file of top-level statements. That class is the global `Program`, but it is published under this separate key so that it only ever acts as a FALLBACK: a bare `Program` reference tries every explicit reading first (the enclosing namespaces, the usings, and the verbatim global `Program`, which a `public partial class Program { }` declares) and reaches this key last. An explicit global `Program` anywhere therefore binds before any implicit one, and only when none is declared do the implicit classes count (one owner gives the edge, several give silence). A resolver given the reference graph (`ResolverDeps.reach`) reads the explicit and the implicit class as ONE name instead, as the compiler does, and chooses among those the referencing project can see, as long as the graph can say something about each of them. `<Program>$` is the name the compiler gave the class before C# 10; no C# source can write it, so no type key or use candidate other than that fallback can ever produce it.
 */
export const IMPLICIT_PROGRAM_KEY = '<Program>$';
/**
 * The marker key of a declaration only its own assembly sees: `internal:<key>`, declared beside `<key>` by the same file. A type whose effective accessibility stops at its assembly (`internal`, `private`, `private protected`, a top-level type with no access modifier, which C# makes internal, or a type nested in one of those), and an extension method that is not public or whose static class is not, carry it; a resolver given the reference graph drops such a definer for a caller of another compilation unless the defining project grants that caller its internals (`InternalsVisibleTo`). The colon puts the key in a string space no C# name can produce. A `partial` type part without an access modifier is not marked, since another part may make it public: the resolver reads it as internal where a part of the same compilation is marked.
 */
export function internalKey(symbolKey) {
    return `internal:${symbolKey}`;
}
/**
 * The head of the key that records one base of the type `typeKey`: `base:<key>`. A type declaration with a base list declares, for each base it lists, the key `base:<key>\t<value>`, the value (`encodeWritten`) holding where the base's name is written and the name. The symbol table lists such a key under its head (`SymbolTable.valuesOf`) and never as a name, and every part of a partial type adds its own. The colon and the tab are in no C# name.
 */
export function baseListKey(typeKey) {
    return `base:${typeKey}`;
}
/** The head of the key that records one base of a C#11 `file` type of the key `typeKey`: `file-base:<key>`, with a value like a base record's. Such a type has no published key and belongs to its file alone, so its bases are kept apart from those of a published type of the same name, and each record is read only for the `file` type of a file that declares it (`fileTypeRef`): a published type, or a `file` type of another file, may share the key and is another type. */
export function fileBaseListKey(typeKey) {
    return `file-base:${typeKey}`;
}
/** The marker key of a C#11 `file` interface of the key `typeKey`: `file-interface:<key>`, declared by the file that declares the interface and read for that file's type alone, as its base records are (`fileBaseListKey`). An interface inherits from its base interfaces, a class from none of the interfaces it lists, and a `file` type publishes no `interface:` mark. */
export function fileInterfaceKey(typeKey) {
    return `file-interface:${typeKey}`;
}
/** What leads the key of a C#11 `file` type where a reading names the type whose body holds it (`fileTypeRef`). The colon is in no C# name, so no published key starts with it. */
export const FILE_TYPE_REF = 'file:';
/** The key `typeKey` as a reading written inside the `file` type of that key names it: `file:<key>`, in `TargetHint.within` and in the type lists of a `CsharpCondition`. A published type, or a `file` type of another file, may have the same full name, so the reading says which it stands in, and the resolver reads for it what the referencing file alone records: its `file-base:` records, and nothing recorded under the published key. */
export function fileTypeRef(typeKey) {
    return `${FILE_TYPE_REF}${typeKey}`;
}
/** The key a type reference of a reading names: the reference itself, or the key behind the mark of a `file` type (`fileTypeRef`). */
export function referencedTypeKey(ref) {
    return ref.startsWith(FILE_TYPE_REF) ? ref.slice(FILE_TYPE_REF.length) : ref;
}
/** The head of the key that records the using directives of a file: `usings`. A file that records a written type (`encodeWritten`) declares `usings\t<value>` once, the value (`encodeUsings`) holding what a name written in that file is read with, so each record holds a name and no reading of its own. */
export const USINGS_KEY = 'usings';
/** The marker key of an interface: `interface:<key>`, declared beside the type key of every interface declaration. A class inherits the nested types of its base class and of no interface it implements, and the base list of a class does not say which of its names is which. */
export function interfaceKey(typeKey) {
    return `interface:${typeKey}`;
}
/** The head of the key that records the instance methods of the type `typeKey`: `methods:<key>`. A part of a type that declares any declares `methods:<key>\t<value>` once, the value (`decodeMethods`) listing each overload by name, shape (`methodShape`) and reach, listed under the head like a base record (`baseListKey`). A static method, an explicit interface implementation (callable through the interface alone) and an extension method are not listed, and a private method only in a `partial` type, whose other parts can call it. The colon is in no C# name. */
export function methodsKey(typeKey) {
    return `methods:${typeKey}`;
}
const METHOD_REACH_MARKS = { public: '', protected: '~', private: '-' };
/** The methods a `methods` record's value lists: entries `<mark><name>:<shape>` joined by a space, the mark `~` for a protected method and `-` for a private one, each followed by `(<type>,<type>,…)` where the declaration writes a parameter type the record can hold (`CsharpMethod.params`). */
export function decodeMethods(value) {
    return value.split(' ').map((entry) => {
        const reach = entry.startsWith('~') ? 'protected' : entry.startsWith('-') ? 'private' : 'public';
        const body = reach === 'public' ? entry : entry.slice(1);
        const paren = body.indexOf('(');
        const head = paren === -1 ? body : body.slice(0, paren);
        const colon = head.indexOf(':');
        return { name: head.slice(0, colon), shape: head.slice(colon + 1), reach, ...(paren === -1 ? {} : { params: body.slice(paren + 1, -1).split(',') }) };
    });
}
/** The marker key of an enum: `enum:<key>`, declared beside the type key of every enum declaration. A member of an enum has the enum's type, and an enum value converts to no other type of the repository, which is what tells an overload that takes it from one that does not. */
export function enumKey(typeKey) {
    return `enum:${typeKey}`;
}
/** The marker key of a type that declares an implicit conversion operator: `converts:<key>`. A value converts to such a type, or such a type to another, in ways its base list does not show, so nothing is concluded from the types of an argument and a parameter where one of them carries the mark. */
export function convertsKey(typeKey) {
    return `converts:${typeKey}`;
}
/** The written type of a parameter or of an argument's declaration as a method record holds it (`CsharpMethod.params`): the keyword of a predefined type, `<offset>:<name>` for a named type, the empty string for any other; a nullable type is read as the type under it. */
function writtenTypeEntry(typeNode, scope, typeParameters) {
    const inner = typeNode.type === 'nullable_type' ? typeNode.childForFieldName('type') : typeNode;
    if (inner.type === 'predefined_type')
        return inner.text;
    // `dynamic` takes every argument, and the grammar reads the word as a plain name.
    if (inner.text === 'dynamic')
        return '';
    const name = writtenName(inner, scope, typeParameters);
    return name === undefined || name === '' ? '' : encodeWritten({ at: inner.startIndex, name });
}
/** The written types of the parameters of the method `method`, as its record entry ends (`(<type>,…)`), or the empty string when no parameter writes a type the record can hold. A parameter with a modifier (`ref`, `out`, `in`, `this`, `params`, `scoped`) writes none. */
function parameterTypes(method, scope) {
    const own = typeParameterNames(method);
    const entries = [];
    for (const param of method.childForFieldName('parameters').namedChildren) {
        const type = param.type === 'parameter' && !param.children.some((c) => c.type === 'modifier') ? param.childForFieldName('type') : null;
        entries.push(type === null ? '' : writtenTypeEntry(type, scope, own));
    }
    while (entries.length > 0 && entries[entries.length - 1] === '')
        entries.pop();
    return entries.length > 0 ? `(${entries.join(',')})` : '';
}
/** Who can call the instance method `method` of the type declaration `owner` (see `CsharpMethod`). */
function methodReach(method, owner) {
    const mods = accessModifiers(method);
    if (mods.has('protected'))
        return mods.has('internal') ? 'public' : 'protected';
    if (mods.has('private'))
        return 'private';
    return mods.has('public') || mods.has('internal') || owner.type === 'interface_declaration' ? 'public' : 'private';
}
/** How many type arguments and arguments a method takes, as far as its declaration says without its types: `<type parameters>:<required parameters>:<all parameters>`, the last `*` for a `params` list. */
function methodShape(method) {
    const list = method.childForFieldName('parameters');
    let required = 0;
    let all = 0;
    let open = hasTokenChild(list, 'params');
    for (const param of list.namedChildren) {
        if (param.type !== 'parameter') {
            open = true;
            continue;
        }
        all++;
        if (!hasTokenChild(param, '='))
            required++;
    }
    return `${typeParameterNames(method).size}:${required}:${open ? '*' : all}`;
}
/** The written type of the receiver of a classic extension method, its first parameter, as a record holds it (`writtenTypeEntry`); the empty string when the parameter writes none the record can hold (a type parameter of the method, an array, a tuple). */
function receiverEntry(method, scope) {
    const first = method.childForFieldName('parameters')?.namedChildren[0];
    const type = first?.type === 'parameter' ? first.childForFieldName('type') : null;
    return type === null || type === undefined ? '' : writtenTypeEntry(type, scope, typeParameterNames(method));
}
/** The shape (`methodShape`) of an extension method as a call through its receiver sees it. The classic form declares the receiver as its first parameter, which the call does not pass. A member of a C# 14 extension block declares no receiver of its own, and the block may hold type parameters the member's own list does not show, so its count of type parameters is left open (`*`). */
function extensionShape(method, blockMember) {
    const [typeParameters, required, all] = methodShape(method).split(':');
    if (blockMember)
        return `*:${required}:${all}`;
    return `${typeParameters}:${Number(required) - 1}:${all === '*' ? all : Number(all) - 1}`;
}
/** True when a call with `typeArguments` written type arguments and `args` arguments can be a call of a method of the shape `shape` (`methodShape`): the counts fit. A call without type arguments fits a generic method too, whose type arguments the compiler infers, and a shape that leaves its type parameters open (`*`) takes any. */
export function shapeTakes(shape, typeArguments, args) {
    const [typeParameters, required, all] = shape.split('|')[0].split(':');
    if (typeArguments > 0 && typeParameters !== '*' && Number(typeParameters) !== typeArguments)
        return false;
    return args >= Number(required) && (all === '*' || args <= Number(all));
}
/** The head of the key that records the members of the type `typeKey` that are no types: `members:<key>`. A part of a type declares `members:<key>\t<value>` once, the value (`decodeMembers`) listing each field, constant, property, event and method by name, static ones included, and the written type of a field or a property. C# reads the members of the types around a simple name, inherited ones included, before any namespace (spec §12.8.4), so such a name is that member and no type of a namespace. Only a type whose members code outside its declaration can read by a simple name lists them (`givesMembers`), a private member only in a `partial` type, and a field or a property named as its own type (`Color Color`) never: where a type fits, C# reads that name as the type (spec §12.8.7.2). */
export function membersKey(typeKey) {
    return `members:${typeKey}`;
}
/** The members a `members` record's value lists: entries `<name>` or `<name>=<offset>:<type name>` joined by a space, a hidden one led by `-`. */
export function decodeMembers(value) {
    return value.split(' ').map((entry) => {
        const hidden = entry.startsWith('-');
        const body = hidden ? entry.slice(1) : entry;
        const equals = body.indexOf('=');
        return equals === -1 ? { name: body, hidden } : { name: body.slice(0, equals), hidden, type: decodeWritten(body.slice(equals + 1)) };
    });
}
/** True when a declaration node carries the modifier `text`. */
function hasModifier(node, text) {
    for (const c of node.children) {
        if (c !== null && c.type === 'modifier' && c.text === text)
            return true;
    }
    return false;
}
/** True when code outside the type declaration `decl` can read its members by a simple name: another part of it (`partial`), or a type derived from it (an interface, or a class or a record that is neither static nor sealed). */
function givesMembers(decl) {
    if (hasModifier(decl, 'partial') || decl.type === 'interface_declaration')
        return true;
    return (decl.type === 'class_declaration' || decl.type === 'record_declaration') && !hasModifier(decl, 'static') && !hasModifier(decl, 'sealed');
}
/** True when a simple name inside the type declaration `decl` can be a member the declaration does not hold: one of another part (`partial`), or one a base it lists hands down. */
function takesMembers(decl) {
    return decl.type !== 'enum_declaration' && (hasModifier(decl, 'partial') || decl.namedChildren.some((c) => c.type === 'base_list'));
}
/** The last simple name of a written type (`Lib.Color` and `Color?` are `Color`), or undefined for a type that is no single name. A member named as its own type (`Color Color`) is read as the type wherever a type fits (C# spec §12.8.7.2). */
function typeSimpleName(typeNode) {
    if (typeNode === null)
        return undefined;
    switch (typeNode.type) {
        case 'identifier':
            return typeNode.text;
        case 'nullable_type':
            return typeSimpleName(typeNode.childForFieldName('type'));
        case 'qualified_name':
        case 'alias_qualified_name':
            return typeSimpleName(typeNode.childForFieldName('name'));
        default:
            return undefined;
    }
}
/** The written type of a field, event or property declaration, or null for any other member. */
function memberTypeNode(member) {
    if (member.type === 'property_declaration')
        return member.childForFieldName('type');
    if (member.type !== 'field_declaration' && member.type !== 'event_field_declaration')
        return null;
    return member.namedChildren.find((c) => c.type === 'variable_declaration')?.childForFieldName('type') ?? null;
}
/** The declarations that give a type a member a simple name can read (see `memberNames`). */
const MEMBER_DECLARATION_TYPES = new Set(['method_declaration', 'property_declaration', 'event_declaration', 'field_declaration', 'event_field_declaration']);
/** The names a member declaration gives its type, with the declaration that says how far they are seen; none for a declaration that names no member a simple name can read (an explicit interface implementation, an indexer, an operator, a nested type, which has a key of its own). */
function memberNames(node) {
    if (node.type !== 'field_declaration' && node.type !== 'event_field_declaration') {
        // A method, a property or an event (`MEMBER_DECLARATION_TYPES`): its own name.
        return node.namedChildren.some((c) => c.type === 'explicit_interface_specifier') ? [] : [node.childForFieldName('name').text];
    }
    const names = [];
    for (const declaration of node.namedChildren) {
        if (declaration.type !== 'variable_declaration')
            continue;
        for (const d of declaration.namedChildren) {
            const name = d.type === 'variable_declarator' ? d.childForFieldName('name') : null;
            if (name !== null && name.type === 'identifier')
                names.push(name.text);
        }
    }
    return names;
}
/** True when a member declaration is private: it says `private` without `protected`, or it carries no access modifier in a class, struct or record, where that is the default (a member of an interface is public by default). */
function isPrivateMember(member, owner) {
    const mods = accessModifiers(member);
    if (mods.has('private'))
        return !mods.has('protected');
    return !mods.has('public') && !mods.has('internal') && !mods.has('protected') && owner.type !== 'interface_declaration';
}
/** The value of a record of a written type (see `baseListKey`). */
export function encodeWritten(written) {
    return `${written.at}:${written.name}`;
}
/** The written type a record's value holds (see `encodeWritten`). */
export function decodeWritten(value) {
    const colon = value.indexOf(':');
    return { at: Number(value.slice(0, colon)), name: value.slice(colon + 1) };
}
/** The value of a file's `usings` record (see `USINGS_KEY`): the using directives the readings of a name depend on, an empty list left out. A directive of the compilation unit is its namespace or type alone; one in a namespace block keeps its block. */
export function encodeUsings({ scope, fileLocalTypes }) {
    const record = {
        prefixes: scope.prefixDecls.map((d) => (d.body.length === 0 ? d.ns : d)),
        global: scope.globalPrefixes,
        aliases: [...scope.aliasDecls],
        statics: scope.staticDecls.map((d) => (d.body.length === 0 ? d.fqn : d)),
        globalStatics: scope.globalStatics,
        local: fileLocalTypes,
    };
    for (const key of Object.keys(record))
        if (record[key].length === 0)
            delete record[key];
    return JSON.stringify(record);
}
/** The using scope a `usings` record's value holds (see `encodeUsings`). */
export function decodeUsings(value) {
    const record = JSON.parse(value);
    const prefixDecls = (record.prefixes ?? []).map((d) => (typeof d === 'string' ? { ns: d, rooted: false, body: [], start: 0, end: 0 } : d));
    const staticDecls = (record.statics ?? []).map((d) => (typeof d === 'string' ? { fqn: d, rooted: false, body: [], start: 0, end: 0 } : d));
    const aliasDecls = new Map(record.aliases ?? []);
    const aliases = new Map();
    for (const [name, decls] of aliasDecls)
        aliases.set(name, decls[decls.length - 1].fqn);
    return {
        scope: { prefixes: prefixDecls.map((d) => d.ns), globalPrefixes: record.global ?? [], aliases, globalAliases: new Map(), aliasDecls, prefixDecls, staticTargets: [], staticDecls, globalStatics: record.globalStatics ?? [] },
        fileLocalTypes: record.local ?? [],
    };
}
/**
 * The readings of a written type of a record, in C# lookup order where it is written: `holder` is the key of the type that writes it, in its base list or, with `inBody`, as the type of one of its members, and `usings` what its file reads names with. The namespaces and the types around the name are those of `holder` itself; the project's own scope (a global using of another file) takes no part.
 */
export function writtenReadings(written, holder, inBody, usings) {
    if (written.name === '')
        return [];
    const plus = holder.indexOf('+');
    const dot = (plus === -1 ? holder : holder.slice(0, plus)).lastIndexOf('.');
    const ns = dot === -1 ? '' : holder.slice(0, dot);
    const enclosingNs = [];
    for (let end = ns.length; end > 0; end = ns.lastIndexOf('.', end - 1))
        enclosingNs.push(ns.slice(0, end));
    // The types whose bodies hold the name, innermost first: a base list lies outside the body of its own type.
    const types = [];
    for (let end = holder.length; end > dot && end !== -1; end = holder.lastIndexOf('+', end - 1))
        types.push(holder.slice(0, end));
    if (!inBody)
        types.shift();
    const place = { line: 0, enclosingNs, at: written.at };
    const alias = written.name.indexOf('::');
    const ref = written.name.startsWith('global::')
        ? { kind: 'plain', ref: written.name.slice('global::'.length), rooted: true, ...place }
        : alias !== -1
            ? { kind: 'alias', aliasName: written.name.slice(0, alias), tail: written.name.slice(alias + 2), ...place }
            : { kind: 'plain', ref: written.name, rooted: false, ...place, ...(types.length > 0 ? { types } : {}) };
    return (assembleCsharpCandidates({ fileNs: '', ...usings, refs: [ref] })[0]?.candidates ?? []);
}
/** The name a type node writes, as a record holds it (`CsharpWritten.name`), or undefined for a type that is no single name (a predefined type, an array, a tuple); the empty string for a type parameter in scope (`typeParameters` adds those of a declaration whose own header writes the name). */
function writtenName(typeNode, scope, typeParameters) {
    const dotted = (node) => {
        switch (node.type) {
            case 'identifier':
                return node.text;
            case 'generic_name':
                return genericKey(node);
            case 'qualified_name': {
                const head = dotted(node.childForFieldName('qualifier'));
                const tail = dotted(node.childForFieldName('name'));
                return head === undefined || tail === undefined ? undefined : `${head}.${tail}`;
            }
            case 'alias_qualified_name': {
                const name = dotted(node.childForFieldName('name'));
                return name === undefined ? undefined : `${node.childForFieldName('alias').text}::${name}`;
            }
            default:
                return undefined;
        }
    };
    if (typeNode.type === 'nullable_type')
        return writtenName(typeNode.childForFieldName('type'), scope, typeParameters);
    if (typeNode.type === 'identifier' && (isTypeParameterInScope(typeNode.text, scope) || typeParameters?.has(typeNode.text) === true))
        return '';
    return dotted(typeNode);
}
/** The declarations that may list bases other types inherit through: an enum's list names its underlying type. */
const BASE_LIST_OWNERS = new Set(['class_declaration', 'interface_declaration', 'struct_declaration', 'record_declaration', 'record_struct_declaration']);
/** The access modifiers a declaration node carries. */
function accessModifiers(node) {
    const out = new Set();
    for (const c of node.children) {
        if (c !== null && c.type === 'modifier' && /^(?:public|internal|protected|private|partial)$/.test(c.text))
            out.add(c.text);
    }
    return out;
}
/** How far the type declaration `node` is seen, given the type declaration around it (`outer`, null at the top level). It is seen by its own assembly only when it, or a type around it, is `internal`, `private` or `private protected`, or has no access modifier where the default is internal (a top-level type) or private (a type nested in a class, struct or record); a type nested in an interface is public by default. */
function typeSeen(node, outer) {
    if (outer !== null && outer.seen === 'assembly')
        return 'assembly';
    const mods = accessModifiers(node);
    let own;
    if (mods.has('public') || (mods.has('protected') && !mods.has('private')))
        own = 'open';
    else if (mods.has('internal') || mods.has('private'))
        own = 'assembly';
    else if (mods.has('partial'))
        own = 'unknown';
    else
        own = outer !== null && outer.node.type === 'interface_declaration' ? 'open' : 'assembly';
    return own === 'open' && outer !== null && outer.seen === 'unknown' ? 'unknown' : own;
}
/** True when an extension method is seen by its own assembly only: the method is not public (or protected), or its static class is seen by its assembly only. A method of the misread C# 14 block form is judged by its class alone. */
function assemblyOnlyExtension(node, owner) {
    if (node.type === 'method_declaration') {
        const mods = accessModifiers(node);
        if (!mods.has('public') && !(mods.has('protected') && !mods.has('private')))
            return true;
    }
    return owner.seen === 'assembly';
}
/** The binary operators that bind looser than `is`: an `is` pattern ends before one of them (the operators that bind tighter, `+`, `*`, `<<`, belong to a constant pattern). */
const TESTS_END_BEFORE = new Set(['||', '&&', '|', '&', '^', '==', '!=', '??']);
/** True when an extension method is private to its static class: a method that says `private` (also `private protected`, which a static class cannot derive from) or says no access modifier at all. A method of the misread C# 14 block form is judged by its class alone, so it is never private here. */
function privateExtension(node) {
    if (node.type !== 'method_declaration')
        return false;
    const mods = accessModifiers(node);
    return mods.has('private') || !(mods.has('public') || mods.has('protected') || mods.has('internal'));
}
/** The first top-level statement of a C# file (a `global_statement` child of the compilation unit), or undefined when the file has none. */
function firstTopLevelStatement(root) {
    return root.namedChildren.find((c) => c?.type === 'global_statement');
}
/** True when `node` has a `static` modifier child. */
function hasStaticModifier(node) {
    for (const c of node.children) {
        if (c !== null && c.type === 'modifier' && c.text === 'static')
            return true;
    }
    return false;
}
/** True when a parameter carries the `this` modifier (the receiver of a classic extension method). */
function isThisParameter(param) {
    for (const c of param.children) {
        if (c !== null && c.type === 'modifier' && c.text === 'this')
            return true;
    }
    return false;
}
/** The declarations that may carry a type-parameter list: a generic type (`class Repository<T>`), method, local function, delegate, or C# 14 extension block. */
const TYPE_PARAMETER_OWNERS = new Set([
    ...TYPE_DECLARATION_TYPES,
    'method_declaration',
    'local_function_statement',
    'delegate_declaration',
    'extension_declaration',
]);
/**
 * True when the bare name `name`, written where the scope `scope` holds, names a type parameter in scope there. C# looks a simple name without type arguments up among the type parameters of the enclosing generic declarations before any member, namespace or using (§7.6.1), so inside `class Repository<Entity>` or `T Resolve<T>()` such a name is never a type of the repository, whatever an imported namespace declares. A type parameter's scope is its whole declaration except the declaration's own attributes (`[A(typeof(T))] class C<T>` names an outer `T`). A name with type arguments (`Entity<int>`) never names a type parameter, so only bare names are asked about; a qualified name cannot start with a type parameter in valid C# (CS0704), and a member access through one (`T.Create()`) is no receiver because the receiver reading asks this function too.
 */
function isTypeParameterInScope(name, scope) {
    for (let t = scope.tp; t !== null; t = t.outer)
        if (t.names.has(name))
            return true;
    return false;
}
/**
 * The name of the extension method `node` declares, or undefined when it declares none. Three
 * shapes are recognised, each inside a TOP-LEVEL (non-nested) `static` class that is not
 * `file`-local — the only place C# allows extension members:
 *  - the classic form: a `method_declaration` whose first parameter carries `this`;
 *  - a C# 14 extension-block member on a grammar that knows the block: a `method_declaration`
 *    whose ancestor is an `extension_declaration`;
 *  - the same member on the shipped pre-C# 14 grammar, which misreads the block as a constructor
 *    named `extension` and its methods as local functions in that constructor's body.
 * Indexing the last shape only ever ADDS a key; nothing else depends on the misreading.
 */
function extensionMethodName(node, scope, type = node.type) {
    if (type !== 'method_declaration' && type !== 'local_function_statement')
        return undefined;
    const decl = scope.typeDecl;
    const owner = decl?.node;
    if (decl === null || owner === undefined || owner.type !== 'class_declaration' || !hasStaticModifier(owner) || decl.fileLocal || decl.nested) {
        return undefined;
    }
    const name = node.childForFieldName('name').text; // a method / local function always has a name
    if (type === 'local_function_statement') {
        // Only a local function DIRECTLY in the body of the misread `extension(…)` constructor of the
        // static class itself; a local function anywhere else is a helper, never an extension member.
        // The walk carries where the node sits under the type (`CsScope.near`).
        return scope.near?.stage === 'ctorGrandchild' && scope.near.type.id === owner.id ? name : undefined;
    }
    // The C# 14 block form on a grammar that knows it: a method inside an extension declaration.
    if (scope.extBelow)
        return name;
    // The classic form: the first parameter carries `this`.
    const first = node.childForFieldName('parameters').namedChild(0);
    return first?.type === 'parameter' && isThisParameter(first) ? name : undefined;
}
/** The key a type declaration `node` declares, read in `scope` of a file whose file-scoped namespace is `fileNs` (see `declarations`), or undefined for one that has no name. */
function declaredTypeKey(node, scope, fileNs) {
    const nameField = node.childForFieldName('name');
    if (nameField === null || nameField.text === '')
        return undefined;
    const ns = [fileNs, blockNamespace(scope)].filter((p) => p !== '').join('.');
    const own = declaredTypeName(node);
    const typeKey = scope.chain === '' ? own : `${scope.chain}+${own}`;
    return ns === '' ? typeKey : `${ns}.${typeKey}`;
}
/**
 * The FULLY-QUALIFIED symbol keys this file DEFINES. The namespace for each type is the
 * file-scoped namespace (if any) joined with the block-namespace ancestor chain. The TYPE
 * part is the enclosing-type chain joined by the reflection separator `+`, ending in the
 * type's own simple name: a top-level type is `<namespace>.<TypeName>`; a nested type is
 * `<namespace>.<Outer>+<Inner>` (deeper: `<Outer>+<Mid>+<Inner>`); at true file scope the
 * namespace prefix is omitted (`<TypeName>` or `<Outer>+<Inner>`). A nested type emits ONLY
 * its `+` key — never also the bare simple name — so it cannot collide with, and silence, a
 * legitimate top-level type of the same simple name in another node. These keys feed the
 * shared SymbolTable; a use's `Outer.Inner` reference resolves to them via the resolver's
 * guarded `+`-boundary split.
 *
 * A C#11 `file`-local type (and anything nested inside one) is NEVER published to the shared
 * cross-file index: it is visible only in its own file, so a cross-file reference to a
 * same-named type must never bind to it, and two files declaring same-named `file` types must
 * not mis-merge into one cross-file definition (zero-FP guard F5).
 *
 * A file with top-level statements also declares the class the compiler synthesizes for them, the global `Program`, under a fallback key that an explicit global `Program` always outranks (IMPLICIT_PROGRAM_KEY).
 */
function declarations(file) {
    const lineOf = lineReader(file.content);
    const out = [];
    const fileNs = fileScopedNamespace(file.tree.rootNode);
    // The instance methods of each type of the file, by type key (see `methodsKey`).
    const methods = new Map();
    // The members of each type of the file that are no types, by type key (see `membersKey`).
    const listedMembers = new Map();
    const listMember = (typeKey, owner, entry) => {
        let listed = listedMembers.get(typeKey);
        if (listed === undefined)
            listedMembers.set(typeKey, (listed = { line: lineOf(owner), entries: new Set() }));
        listed.entries.add(entry);
    };
    // The shapes of the extension methods of the file, by extension key (see `extensionShapesKey`).
    const extensionShapes = new Map();
    // Set once a record of a written type is declared: the file then declares its using directives too.
    let written = false;
    const fileLocalTypes = [];
    const record = (head, typeNode, scope, line, typeParameters) => {
        const name = typeNode === null ? undefined : writtenName(typeNode, scope, typeParameters);
        if (name === undefined)
            return;
        written = true;
        out.push({ symbolKey: `${head}\t${encodeWritten({ at: typeNode.startIndex, name })}`, line });
    };
    walkCs(file.tree.rootNode, (node, scope, parentOf) => {
        // The node's type is read once: the visitor compares it many times, for every node of the file.
        const type = node.type;
        const owner = scope.typeDecl;
        const line = lineOf(node);
        // The members of a type other files can name, declared directly in its body: each name that is no type (see `membersKey`), and each instance method (see `methodsKey`).
        // Such a declaration stands in the body of a type and nowhere else, so the nearest type around it is its own.
        if (owner !== null && MEMBER_DECLARATION_TYPES.has(type) && !owner.fileLocal && owner.node.type !== 'enum_declaration') {
            const ns = [fileNs, blockNamespace(scope)].filter((p) => p !== '').join('.');
            const typeKey = ns === '' ? scope.chain : `${ns}.${scope.chain}`;
            const hidden = isPrivateMember(node, owner.node);
            const typeNode = memberTypeNode(node);
            const listsIt = givesMembers(owner.node) && (!hidden || hasModifier(owner.node, 'partial'));
            for (const name of memberNames(node)) {
                if (listsIt && name !== typeSimpleName(typeNode)) {
                    const typeName = typeNode === null ? undefined : writtenName(typeNode, scope);
                    if (typeName !== undefined && typeName !== '')
                        written = true;
                    listMember(typeKey, owner.node, `${hidden ? '-' : ''}${name}${typeName === undefined || typeName === '' ? '' : `=${encodeWritten({ at: typeNode.startIndex, name: typeName })}`}`);
                }
                if (type === 'method_declaration' && !hasStaticModifier(node)) {
                    const reach = methodReach(node, owner.node);
                    if (reach !== 'private' || accessModifiers(owner.node).has('partial')) {
                        let listed = methods.get(typeKey);
                        if (listed === undefined)
                            methods.set(typeKey, (listed = { line: lineOf(owner.node), entries: new Set() }));
                        const types = parameterTypes(node, scope);
                        if (types.includes(':'))
                            written = true;
                        listed.entries.add(`${METHOD_REACH_MARKS[reach]}${name}:${methodShape(node)}${types}`);
                    }
                }
            }
        }
        // The parameters of a primary constructor: a record's are its public properties, a class's or a struct's are seen by every part of the type and by no other.
        // A primary constructor's list is the type's own child, in its header (outside its body); the type is asked for only there.
        if (type === 'parameter' && owner !== null && !owner.fileLocal && scope.bodyChain !== scope.chain && scope.near?.stage === 'member' && scope.near.type.id === owner.node.id) {
            const name = node.childForFieldName('name');
            const ns = [fileNs, blockNamespace(scope)].filter((p) => p !== '').join('.');
            const typeKey = ns === '' ? scope.chain : `${ns}.${scope.chain}`;
            const property = owner.node.type.startsWith('record');
            if (name !== null && givesMembers(owner.node) && (property || hasModifier(owner.node, 'partial')))
                listMember(typeKey, owner.node, `${property ? '' : '-'}${name.text}`);
            return undefined;
        }
        // A type that declares an implicit conversion operator says so (see `convertsKey`).
        if (type === 'conversion_operator_declaration' && owner !== null && !owner.fileLocal && hasTokenChild(node, 'implicit')) {
            const ns = [fileNs, blockNamespace(scope)].filter((p) => p !== '').join('.');
            const symbolKey = convertsKey(ns === '' ? scope.chain : `${ns}.${scope.chain}`);
            if (!out.some((d) => d.symbolKey === symbolKey))
                out.push({ symbolKey, line: lineOf(owner.node) });
            return undefined;
        }
        const extName = extensionMethodName(node, scope, type);
        if (extName !== undefined) {
            const ns = [fileNs, blockNamespace(scope)].filter((p) => p !== '').join('.');
            const line = lineOf(node);
            const assemblyOnly = assemblyOnlyExtension(node, scope.typeDecl);
            const hidden = privateExtension(node);
            // The key of the method in its namespace (`extensionKey`), and the key it has in its class: `using static T;` imports the extension methods of T alone.
            const className = declaredTypeName(scope.typeDecl.node);
            const blockMember = type === 'local_function_statement' || scope.extBelow;
            const receiver = blockMember ? '' : receiverEntry(node, scope);
            if (receiver.includes(':'))
                written = true;
            const shape = extensionShape(node, blockMember) + (receiver === '' ? '' : `|${receiver}`);
            for (const symbolKey of [extensionKey(ns, extName), classExtensionKey(ns === '' ? className : `${ns}.${className}`, extName)]) {
                out.push({ symbolKey, line });
                if (assemblyOnly)
                    out.push({ symbolKey: internalKey(symbolKey), line });
                let listed = extensionShapes.get(symbolKey);
                if (listed === undefined)
                    extensionShapes.set(symbolKey, (listed = { line, shapes: new Set() }));
                // A method only its own assembly sees says so in its shape (`-`), and a private one (`~`) says it is seen by its own class: the mark of the key (`internalKey`) speaks for a file, and one file may hold a public, an internal and a private method of one name.
                listed.shapes.add(hidden ? `~${shape}` : assemblyOnly ? `-${shape}` : shape);
            }
            return undefined;
        }
        if (!TYPE_KEY_DECLARATION_TYPES.has(type))
            return undefined;
        const symbolKey = declaredTypeKey(node, scope, fileNs);
        if (symbolKey === undefined)
            return undefined;
        // C#11 `file`-local type → not a cross-file resolution target. Skip publishing its FQN; its base list is recorded apart (`fileBaseListKey`).
        const fileLocal = isFileLocalType(node, scope);
        if (fileLocal) {
            fileLocalTypes.push(symbolKey);
            if (type === 'interface_declaration')
                out.push({ symbolKey: fileInterfaceKey(symbolKey), line: lineOf(node) });
        }
        else {
            out.push({ symbolKey, line: lineOf(node) });
            if (typeSeen(node, scope.typeDecl) === 'assembly')
                out.push({ symbolKey: internalKey(symbolKey), line: lineOf(node) });
            if (type === 'interface_declaration')
                out.push({ symbolKey: interfaceKey(symbolKey), line: lineOf(node) });
            if (type === 'enum_declaration')
                out.push({ symbolKey: enumKey(symbolKey), line: lineOf(node) });
        }
        // The base list (see `baseListKey`): `class C(int x) : Base(x)` writes the base's type first and its arguments after it.
        const list = BASE_LIST_OWNERS.has(type) ? node.namedChildren.find((c) => c.type === 'base_list') : undefined;
        for (const entry of list?.namedChildren ?? []) {
            const typeNode = entry.type === 'primary_constructor_base_type' ? entry.namedChild(0) : entry;
            if (typeNode !== null && typeNode.type !== 'argument_list')
                record(fileLocal ? fileBaseListKey(symbolKey) : baseListKey(symbolKey), typeNode, scope, line, typeParameterNames(node));
        }
        return undefined;
    });
    for (const [typeKey, listed] of listedMembers)
        out.push({ symbolKey: `${membersKey(typeKey)}\t${[...listed.entries].join(' ')}`, line: listed.line });
    for (const [typeKey, listed] of methods)
        out.push({ symbolKey: `${methodsKey(typeKey)}\t${[...listed.entries].join(' ')}`, line: listed.line });
    for (const [key, listed] of extensionShapes)
        out.push({ symbolKey: `${extensionShapesKey(key)}\t${[...listed.shapes].join(' ')}`, line: listed.line });
    if (written)
        out.push({ symbolKey: `${USINGS_KEY}\t${encodeUsings({ scope: buildUsingScope(file, fileNsInfo(file.tree.rootNode, fileNs)), fileLocalTypes })}`, line: 1 });
    // Top-level statements compile into a class named `Program` in the global namespace, which the source never declares; `WebApplicationFactory<Program>` names it. Publish it at the first statement under the fallback key (see IMPLICIT_PROGRAM_KEY), unless the file declares a global `Program` itself (`public partial class Program { }`), whose own key already covers it.
    const firstStatement = firstTopLevelStatement(file.tree.rootNode);
    if (firstStatement && !out.some((d) => d.symbolKey === 'Program')) {
        out.push({ symbolKey: IMPLICIT_PROGRAM_KEY, line: lineOf(firstStatement) });
    }
    return out;
}
const NAMESPACE_NODE_TYPES = new Set([
    'qualified_name',
    'identifier',
    'generic_name',
    'alias_qualified_name',
]);
/** The imported namespace/type dotted text of a `using_directive`. When `skipName` is the
 *  directive's `name`-field node (the alias identifier in `using Alias = Foo.Bar;`), it is
 *  skipped so the ALIASED target is returned, not the alias name. The text is normalized so a
 *  `global::`-rooted import (`global::Foo.Bar`) records the clean dotted FQN. */
function directiveNamespaceText(directive, skipName = null) {
    for (const c of directive.namedChildren) {
        if (c === null)
            continue;
        if (skipName !== null && c.id === skipName.id)
            continue;
        if (NAMESPACE_NODE_TYPES.has(c.type))
            return stripGlobalQualifier(c.text);
    }
    return undefined;
}
/**
 * True when a `declaration_expression` sits where C# lets one declare a variable: as an `out` argument (`F(out T x)`), or as an element, at any tuple depth, of the target of a deconstruction (`(T a, U b) = …`, `foreach ((T a, U b) in …)`). The grammar also reads a comparison pair in an argument list, `F(i < A, j > B)` or `F(x.i < A, j > B)`, as a declaration of a variable `B` of the generic type `i<A, j>` or `x.i<A, j>`; that reading sits in a plain argument and is rejected here, and so is a declaration-shaped element of a tuple that is not a deconstruction target.
 */
function declaresVariable(scope, parentOf) {
    const arg = parentOf(); // a declaration expression is always an argument's child
    if (hasTokenChild(arg, 'out'))
        return true;
    // The tuple the argument stands in, and what that tuple stands in, are carried down the walk (`scope.tuple`): a tuple in an argument of a tuple continues the nest, and the outermost tuple of the nest is the target. Asking each node for its parent instead costs the square of the size of a file of such lines.
    const nest = scope.tuple;
    if (nest === null || nest.stage === 'tuple')
        return false;
    const [tuple, target] = nest.stage === 'arg' ? [nest.root, nest.rootParent] : [nest.self, nest.selfParent];
    return target !== null && (target.type === 'assignment_expression' || target.type === 'foreach_statement') && target.childForFieldName('left')?.id === tuple.id;
}
/** True when a using directive's namespace is written after `global::` (`using global::Core;`): it names that namespace from the global namespace. */
function isRootedDirective(directive) {
    return directive.namedChildren.some((c) => c !== null && NAMESPACE_NODE_TYPES.has(c.type) && c.text.startsWith('global::'));
}
/** True when the directive has an anonymous token child of the given keyword type. */
function hasTokenChild(directive, token) {
    for (const c of directive.children) {
        if (c !== null && !c.isNamed && c.type === token)
            return true;
    }
    return false;
}
/** The dotted text of a chain of plain identifiers (`Shop.Core.Customer`, a member access or a qualified name), or undefined for any other expression. */
function dottedName(node) {
    if (node.type === 'identifier')
        return node.text;
    if (node.type !== 'member_access_expression' && node.type !== 'qualified_name')
        return undefined;
    const head = dottedName(node.childForFieldName(node.type === 'qualified_name' ? 'qualifier' : 'expression'));
    const tail = node.childForFieldName('name');
    return head !== undefined && tail.type === 'identifier' ? `${head}.${tail.text}` : undefined;
}
/** The leftmost identifier of a chain of member accesses (`App` of `App.Models.Order`), or the empty string when the chain starts with anything else, a `global::` name included, which no name this file declares can shadow. */
function leftmostName(node) {
    let cur = node;
    while (cur.type === 'member_access_expression')
        cur = cur.childForFieldName('expression');
    return cur.type === 'identifier' ? cur.text : '';
}
/** Strip a leading `global::` alias qualifier (R12): `global::A.B.Base` → `A.B.Base`, resolved
 *  as a fully-qualified name from the root. A NON-`global` extern/using alias qualifier
 *  (`Lib::A.B`) is left intact — its `::` text never matches a dot-only declaration key, so it
 *  stays silence-by-luck (R13), never mis-binding a same-tail type. */
function stripGlobalQualifier(text) {
    return text.startsWith('global::') ? text.slice('global::'.length) : text;
}
/** `A.B<C<D>>.E` → `A.B.E`: drop every (nested) type-argument list from a written type name. */
function stripTypeArguments(text) {
    let depth = 0;
    let out = '';
    for (const ch of text) {
        if (ch === '<')
            depth++;
        else if (ch === '>')
            depth = Math.max(0, depth - 1);
        else if (depth === 0)
            out += ch;
    }
    return out;
}
/**
 * The generic arity of a type argument or type parameter list written as `text` (`<int, Dictionary<K, V>>` → 2, `<(int, int)>` → 1, the unbound `<,>` → 2 and `<>` → 1): the commas at the list's own level, plus one. C# looks a name with K type arguments up among the types with K type parameters only (spec §7.6.1), so the arity is part of every C# type key, as the .NET reflection name writes it: `Result` for a non-generic type, ``Result`1`` for `Result<T>`.
 */
function arityOf(list) {
    let depth = 0;
    let commas = 0;
    for (const ch of list) {
        if (ch === '<' || ch === '(' || ch === '[')
            depth++;
        else if (ch === '>' || ch === ')' || ch === ']')
            depth--;
        else if (ch === ',' && depth === 1)
            commas++;
    }
    return commas + 1;
}
/** `A.B<C<D>, E>.F` → ``A.B`2.F``: every type-argument list of a written type name becomes its arity (see `arityOf`), so the name reads as a key. */
function withArity(text) {
    let depth = 0;
    let list = '';
    let out = '';
    for (const ch of text) {
        if (ch === '<')
            depth++;
        if (depth > 0)
            list += ch;
        else
            out += ch;
        if (ch === '>' && depth > 0 && --depth === 0) {
            out += `\`${arityOf(list)}`;
            list = '';
        }
    }
    return out;
}
/** The key segment of a `generic_name` (`Result<int>` → ``Result`1``): its identifier and the arity of its type-argument list. */
function genericKey(generic) {
    const id = generic.namedChildren.find((c) => c !== null && c.type === 'identifier').text;
    const args = generic.namedChildren.find((c) => c !== null && c.type === 'type_argument_list');
    return `${id}\`${arityOf(args.text)}`;
}
/** The key segment a type declaration declares: its name, and its arity when it declares type parameters (`class Result<T>` → ``Result`1``). */
function declaredTypeName(decl) {
    const name = decl.childForFieldName('name')?.text ?? '';
    const list = decl.namedChildren.find((c) => c !== null && c.type === 'type_parameter_list');
    const arity = list === undefined || list === null ? 0 : list.namedChildren.filter((c) => c !== null && c.type === 'type_parameter').length;
    return name === '' || arity === 0 ? name : `${name}\`${arity}`;
}
/** Build the file's using scope: file-local plain prefixes, project-wide `global using`
 *  prefixes, the alias map (file-local + project-wide global aliases tracked apart), and the
 *  fully-resolved target type of each `using static` / `global using static` directive. */
function buildUsingScope(file, info = fileNsInfo(file.tree.rootNode)) {
    const lineOf = lineReader(file.content);
    const prefixes = [];
    const globalPrefixes = [];
    const aliases = new Map();
    const globalAliases = new Map();
    const aliasDecls = new Map();
    const prefixDecls = [];
    const staticTargets = [];
    const staticDecls = [];
    const globalStatics = [];
    walkCs(file.tree.rootNode, (node, scope) => {
        // A using directive stands in the compilation unit or in a namespace body, never inside a type or a statement: those are not entered.
        if (TYPE_KEY_DECLARATION_TYPES.has(node.type) || node.type === 'global_statement')
            return false;
        if (node.type !== 'using_directive')
            return undefined;
        // `using static N.C;` imports a type's static MEMBERS, not a namespace → NO namespace
        // prefix. But the TARGET type `N.C` IS a real type dependency of this file (A8/A11),
        // resolved like an alias RHS (already fully-qualified). Record it as a static target.
        if (hasTokenChild(node, 'static')) {
            const target = directiveNamespaceText(node);
            if (target !== undefined && target !== '') {
                staticTargets.push({ fqn: target, line: lineOf(node) });
                const block = directiveBlock(file, node, scope, info);
                const fqn = withArity(target);
                staticDecls.push({ fqn, rooted: isRootedDirective(node), body: directiveBodyChain(info, node, scope), start: block.start, end: block.end });
                if (hasTokenChild(node, 'global'))
                    globalStatics.push(fqn);
            }
            return undefined;
        }
        // `using Alias = Foo.Bar;` — the `name` field is the alias; record alias→FQN. Do
        // NOT treat the alias as a namespace prefix. A `global using Alias = ...` is ALSO
        // recorded apart so the consumer's relation pass can apply the alias project-wide (A12).
        const aliasName = node.childForFieldName('name');
        if (aliasName !== null) {
            const written = directiveNamespaceText(node, aliasName);
            // A closed-generic alias target (`using R = Shop.Core.Repository<Order>;`) binds by its
            // plain container name — declaration keys carry no arity (the embedded type arguments are
            // harvested separately as their own references).
            const fqn = written === undefined ? undefined : withArity(written);
            if (fqn !== undefined && fqn !== '') {
                aliases.set(aliasName.text, fqn);
                const targetNode = node.namedChildren.find((c) => c !== null && c.id !== aliasName.id);
                const decls = aliasDecls.get(aliasName.text) ?? [];
                const block = directiveBlock(file, node, scope, info);
                decls.push({ fqn, body: directiveBodyChain(info, node, scope), rooted: targetNode?.text.startsWith('global::') === true, outer: outerUsings(info, scope), start: block.start, end: block.end });
                aliasDecls.set(aliasName.text, decls);
                if (hasTokenChild(node, 'global'))
                    globalAliases.set(aliasName.text, fqn);
            }
            return undefined;
        }
        // Plain `using Foo.Bar;` or `global using Foo.Bar;` — a namespace import. Either binds
        // for THIS file; a `global using` is ALSO recorded apart so the consumer's relation pass can apply it
        // project-wide to every C# file.
        const ns = directiveNamespaceText(node);
        if (ns !== undefined && ns !== '') {
            if (hasTokenChild(node, 'global'))
                globalPrefixes.push(ns);
            else {
                prefixes.push(ns);
                const block = directiveBlock(file, node, scope, info);
                prefixDecls.push({ ns, rooted: isRootedDirective(node), body: directiveBodyChain(info, node, scope), start: block.start, end: block.end });
            }
        }
        return undefined;
    });
    return { prefixes, globalPrefixes, aliases, globalAliases, aliasDecls, prefixDecls, staticTargets, staticDecls, globalStatics };
}
/** The enclosing-namespace chain of a using directive, innermost first: the namespace body that holds it. A directive above a file-scoped `namespace X;` sits in the compilation unit (empty chain), one below it in the namespace body. */
/** The text range of the block that holds a using directive: the namespace declaration around it, or from a file-scoped `namespace X;` to the end of the file when the directive sits below one, or the whole file when it sits in the compilation unit. An alias reaches the uses inside that range and no other. */
function directiveBlock(file, directive, scope, info) {
    if (scope.ns !== null)
        return { start: scope.ns.decl.startIndex, end: scope.ns.decl.endIndex };
    const root = file.tree.rootNode;
    if (info.scopedStart !== undefined && directive.startIndex > info.scopedStart)
        return { start: info.scopedStart, end: root.endIndex };
    return { start: 0, end: root.endIndex };
}
/** The using directives of every namespace declaration around the body that holds `directive`, innermost first, the declarations without any left out: in C# they take part in the lookup of the directive's target at their own namespace (spec §7.8.1), while those of the body that holds the directive do not (§14.5.2). The compilation unit's own usings are not listed (a deliberate silence: C# reads them only after the global namespace). */
function outerUsings(info, scope) {
    if (scope.ns === null)
        return [];
    return outerList(scope.ns, info).map((o) => ({ ns: o.ns, prefixes: [...o.prefixes], aliases: [...o.aliases], statics: [...o.statics] }));
}
/** The using directives of the namespace declaration `frame`, as the lookup from a directive in a body inside it reads them; null when it has none (or its namespace has no name to spell). Read once per declaration. */
function nsEntry(frame, info) {
    if (frame.entry !== undefined)
        return frame.entry;
    const body = frame.decl.childForFieldName('body');
    const prefixes = [];
    const aliases = [];
    const statics = [];
    for (const d of body.namedChildren) {
        if (d.type !== 'using_directive')
            continue;
        if (hasTokenChild(d, 'static')) {
            const target = directiveNamespaceText(d);
            if (target !== undefined && target !== '')
                statics.push(isRootedDirective(d) ? `global::${withArity(target)}` : withArity(target));
            continue;
        }
        const aliasName = d.childForFieldName('name');
        if (aliasName !== null)
            aliases.push(aliasName.text);
        else {
            const ns = directiveNamespaceText(d);
            if (ns !== undefined && ns !== '')
                prefixes.push(isRootedDirective(d) ? `global::${ns}` : ns);
        }
    }
    let entry = null;
    if (prefixes.length > 0 || aliases.length > 0 || statics.length > 0) {
        // The namespace the declaration stands for, spelled as the levels of the lookup are (`directiveBodyChain`): the chain of a node directly in its body, innermost first.
        const below = info.scopedStart !== undefined && body.startIndex > info.scopedStart;
        const ns = namespaceChain(below ? info.fileNs : '', frame)[0];
        if (ns !== undefined)
            entry = { ns, prefixes, aliases, statics };
    }
    frame.entry = entry;
    return entry;
}
/** The using directives of the namespace declarations around the body of `frame`, innermost first, those without any left out; memoised on each declaration so that a deep nest of namespaces reads each once. */
function outerList(frame, info) {
    const pending = [];
    for (let f = frame; f !== null && f.outerList === undefined; f = f.outer)
        pending.push(f);
    while (pending.length > 0) {
        const f = pending.pop();
        const outside = f.outer === null ? undefined : nsEntry(f.outer, info);
        const rest = f.outer === null ? [] : f.outer.outerList;
        f.outerList = outside === null || outside === undefined ? rest : [outside, ...rest];
    }
    return frame.outerList;
}
function directiveBodyChain(info, directive, scope) {
    const below = info.scopedStart !== undefined && directive.startIndex > info.scopedStart;
    return namespaceChain(below ? info.fileNs : '', scope.ns);
}
/**
 * Collect the `global using Foo.Bar;` namespace prefixes a C# file declares (project-wide
 * imports). Used by the cross-file pre-pass in the consumer's relation pass to aggregate the global usings of every
 * file of a project before per-file resolution, so a `global using` in ANY file of the project
 * qualifies bare names in EVERY file of that project (R5, M6). Aliases and `using static` are file-local (per the C# spec, a `global using static`
 * / `global using alias` is still project-wide, but its members/alias are not a namespace
 * prefix), so only the namespace-import global prefixes are aggregated here.
 */
export function collectGlobalUsings(file) {
    return buildUsingScope(file).globalPrefixes;
}
/**
 * Collect the types the `global using static N.C;` directives of a C# file name (project-wide imports of the nested types and the extension methods of `N.C`), as the cross-file pre-pass of the consumer's relation pass aggregates them per project beside the global namespace imports. A type's type arguments are written as their arity (``Repo`1``), as in a type key.
 */
export function collectGlobalUsingStatics(file) {
    return buildUsingScope(file).globalStatics;
}
/**
 * Collect the `global using Alias = Foo.Bar;` aliases a C# file declares (project-wide
 * aliases, A12). Used by the cross-file pre-pass in the consumer's relation pass to aggregate every file's global
 * aliases before per-file resolution, so a `global using` alias declared in ANY file is usable
 * in EVERY file. The alias RHS is resolved fully-qualified vs the global namespace (C# resolves
 * an alias RHS ignoring other usings and the enclosing namespace), so the captured dotted FQN
 * IS the resolved target in the declaring file's context — aggregating `[alias, fqn]` pairs is
 * sufficient. Returned as entries so the consumer's relation pass can union them into a project-wide alias map.
 */
export function collectGlobalUsingAliases(file) {
    return [...buildUsingScope(file).globalAliases.entries()];
}
/** The enclosing-namespace prefixes for a reference, INNERMOST first. For a reference in
 *  `namespace App.Services.Sub` (file-scoped `App` + block chain `Services.Sub`) the chain
 *  is `["App.Services.Sub", "App.Services", "App"]` — C# looks an unqualified/partial name
 *  up against each progressively-shorter enclosing namespace, innermost outward, before the
 *  imports. An empty result means the reference sits at true file scope. */
function namespaceChain(fileNs, ns) {
    const build = () => {
        const segments = [fileNs, ns?.joined ?? '']
            .filter((p) => p !== '')
            .join('.')
            .split('.')
            .filter((s) => s !== '');
        const chain = [];
        for (let i = segments.length; i >= 1; i--)
            chain.push(segments.slice(0, i).join('.'));
        return chain;
    };
    if (ns === null)
        return build();
    // Read once per namespace: a node's chain is its namespace's, however many nodes sit in it (a copy, so no two descriptors share an array).
    if (fileNs === '')
        return (ns.chainPlain ??= build()).slice();
    return (ns.chainWithFile ??= build()).slice();
}
function fileNsInfo(root, fileNs = fileScopedNamespace(root)) {
    const scoped = root.namedChildren.find((c) => c !== null && c.type === 'file_scoped_namespace_declaration');
    return { fileNs, scopedStart: scoped?.startIndex };
}
/** Receiver node types that name a TYPE, never an instance (`base.X()`, `string.Join()`,
 *  `List<int>.X`, `A.B.X()` as a qualified name) — an extension method is never called on them. */
const NON_INSTANCE_RECEIVERS = new Set(['base', 'predefined_type', 'generic_name', 'qualified_name', 'alias_qualified_name']);
/** `System.Object` member names. Every receiver has these as instance methods, and an instance
 *  method always wins over a same-named extension method, so a call to one of them is never an
 *  extension-method call even when an in-repo extension of that name is in scope. */
const OBJECT_MEMBER_NAMES = new Set(['ToString', 'Equals', 'GetHashCode', 'GetType', 'MemberwiseClone', 'ReferenceEquals']);
/** Declaring node types whose `name` field introduces a value or member name. */
const NAME_DECLARING_TYPES = new Set([
    'variable_declarator',
    'parameter',
    'method_declaration',
    'local_function_statement',
    'property_declaration',
    'event_declaration',
    'enum_member_declaration',
    'delegate_declaration',
    'declaration_pattern',
    'declaration_expression',
    'catch_declaration',
    'from_clause',
    'let_clause',
    'join_clause',
    'join_into_clause',
    'tuple_pattern',
    'receiver_parameter',
    ...TYPE_DECLARATION_TYPES,
]);
/** The nodes a declared name is scoped to. */
const SCOPE_NODES = new Set(['block', 'for_statement', 'using_statement', 'fixed_statement', 'switch_section', 'catch_clause', 'switch_expression_arm', 'method_declaration', 'constructor_declaration', 'destructor_declaration', 'accessor_declaration', 'local_function_statement', 'lambda_expression', 'anonymous_method_expression', 'operator_declaration', 'conversion_operator_declaration', 'indexer_declaration', 'property_declaration', 'arrow_expression_clause', 'compilation_unit', ...TYPE_DECLARATION_TYPES]);
/**
 * Every name this file DECLARES that is not a namespace: locals, parameters (method, lambda,
 * primary-constructor), fields, properties, events, methods and local functions, enum members,
 * pattern/`out var`/deconstruction designations, `foreach`/`catch`/query range variables, and the
 * file's own type names — collected file-wide, not per scope. An explicit interface implementation
 * declares no such name. A type parameter is not a value: it
 * is scoped to its own declaration by `isTypeParameterInScope`, never file-wide.
 *
 * WHY FILE-WIDE (the M16 shadow guard): a member access `X.Member` reads as a static access
 * through the TYPE `X` only when no nearer value named `X` is in scope. Deciding real C# scoping
 * would need the enclosing method, lambda and type bodies; over-approximating to the whole file
 * can only drop a reading (a missed edge), never add one, which is the direction the zero-false-
 * positive contract allows. Also returns the ordinary (non-extension) method names the file
 * declares: a call `x.Name()` whose name the file itself declares as a method is most likely that
 * instance method, which C# prefers over any extension method.
 */
function collectDeclaredNames(root, fileNs) {
    const declaredNames = new Set();
    // On the same walk: the scope of every node by node id, for the helpers that are handed a node a few levels under the one a later walk is at, and the keys of the types the file declares but keeps to itself (the C#11 `file` types and the types nested in them; see `CsharpExtract.fileLocalTypes`).
    const scopes = new Map();
    const fileLocalTypes = [];
    // The names a type declaration gives, and the names anything else gives: a name of the first and not of the second is a type, whatever the file does with values.
    const typeNames = new Set();
    const methodNames = new Set();
    const valueNames = new Set();
    // The keys of the types of the file that can hold a member the file does not show (`takesMembers`).
    const openTypes = new Set();
    const typedNames = new Map();
    const typed = (name, type, within, member = false, constant = false, inferred = type !== null && type.type === 'implicit_type') => {
        const entry = { type: type !== null && type.type === 'implicit_type' ? null : type, start: within.startIndex, end: within.endIndex, member, ...(constant ? { constant } : {}), ...(inferred ? { inferred } : {}) };
        const list = typedNames.get(name);
        if (list === undefined)
            typedNames.set(name, [entry]);
        else
            list.push(entry);
    };
    walkScoped(root, { cs: TOP_SCOPE, scope: root, type: null, listOf: null }, (node, inherited, parentOf) => {
        // The node's type is read once: the visitor asks it many times, for every node of the file.
        const type = node.type;
        const scope = csSeen(node, inherited.cs);
        scopes.set(node.id, scope);
        if (TYPE_KEY_DECLARATION_TYPES.has(type) && isFileLocalType(node, scope)) {
            const key = declaredTypeKey(node, scope, fileNs);
            if (key !== undefined)
                fileLocalTypes.push(key);
        }
        const { scope: around, type: holderType } = inherited;
        if (TYPE_DECLARATION_TYPES.has(type) && takesMembers(node)) {
            const key = declaredTypeKey(node, scope, fileNs);
            if (key !== undefined)
                openTypes.add(key);
        }
        if (type === 'implicit_parameter' || type === 'single_variable_designation') {
            declaredNames.add(node.text);
            typed(node.text, null, around, false, false, type === 'implicit_parameter');
        }
        else if (type === 'foreach_statement') {
            const left = node.childForFieldName('left');
            if (left.type === 'identifier') {
                declaredNames.add(left.text); // `foreach (var (a, b) in …)` is a pattern
                typed(left.text, node.childForFieldName('type'), node);
            }
        }
        else if ((type === 'method_declaration' || type === 'property_declaration' || type === 'event_declaration') && node.namedChildren.some((c) => c.type === 'explicit_interface_specifier')) {
            // An explicit interface implementation (`ISettings IHasSettings.Settings => …`) gives its type no member of that name: it is reached through the interface alone (C# spec §18.6.2), so a simple name beside it still names a type, and a call of that name on a value of the class is not its call.
        }
        else if (NAME_DECLARING_TYPES.has(type)) {
            // An ordinary (non-extension) method or local function also names a callable member.
            const ordinaryMethod = (type === 'method_declaration' || type === 'local_function_statement') && extensionMethodName(node, scope, type) === undefined;
            const children = node.children;
            for (let i = 0; i < children.length; i++) {
                const c = children[i];
                if (c === null || c.type !== 'identifier' || node.fieldNameForChild(i) !== 'name')
                    continue;
                const name = c.text;
                declaredNames.add(name);
                if (!TYPE_DECLARATION_TYPES.has(type))
                    valueNames.add(name);
                else
                    typeNames.add(name);
                if (ordinaryMethod)
                    methodNames.add(name);
                if (type === 'parameter') {
                    // A parameter is in scope in the declaration its list belongs to; a primary constructor's in the whole type.
                    // A parameter with no type is a lambda's, whose type C# infers: `(Status, i) => …`.
                    const written = node.childForFieldName('type');
                    typed(name, written, inherited.listOf ?? around, false, false, written === null);
                }
                else if (type === 'property_declaration') {
                    if (holderType !== null)
                        typed(name, node.childForFieldName('type'), holderType, true);
                }
                else if (type === 'catch_declaration' || type === 'from_clause' || type === 'let_clause' || type === 'join_clause' || type === 'join_into_clause') {
                    typed(name, null, around);
                }
            }
        }
        if (type === 'variable_declaration') {
            const holder = parentOf();
            const member = (holder.type === 'field_declaration' || holder.type === 'event_field_declaration') && holderType !== null;
            for (const d of node.namedChildren) {
                const name = d.type === 'variable_declarator' ? d.childForFieldName('name') : null;
                if (name !== null && name.type === 'identifier')
                    typed(name.text, node.childForFieldName('type'), member ? holderType : around, member, hasModifier(holder, 'const'));
            }
        }
        const below = csBelow(node, scope, parentOf) ?? scope;
        const opens = SCOPE_NODES.has(type);
        // The parameters of a list are in scope in the declaration the list belongs to.
        const lists = type === 'parameter_list' || type === 'bracketed_parameter_list';
        if (below === inherited.cs && !opens && !lists && inherited.listOf === null)
            return undefined;
        return { cs: below, scope: opens ? node : around, type: TYPE_DECLARATION_TYPES.has(type) ? node : holderType, listOf: lists ? parentOf() : null };
    });
    const typeOnlyNames = new Set([...typeNames].filter((n) => !valueNames.has(n)));
    return { declaredNames, typeOnlyNames, methodNames, openTypes, typedNames, scopes, fileLocalTypes };
}
/**
 * Extract one C# file's alias-UNRESOLVED reference descriptors + full file-local using scope.
 *
 * PURE over the file's bytes/AST: takes NO `options` and does NO alias/using/project-global
 * resolution. Because the AST node is destroyed after `tree.delete()`, every descriptor carries
 * its enclosing-namespace chain PRECOMPUTED as `string[]` (never a live node). The emit ORDER —
 * `using static` targets first, then the C#12 alias-RHS embedded-types walk, then the main
 * type-position walk — is preserved exactly; `assembleCsharpCandidates` replays it in order.
 */
export function extractCsharpRefs(file) {
    const lineOf = lineReader(file.content);
    const info = fileNsInfo(file.tree.rootNode);
    const scope = buildUsingScope(file, info);
    const fileNs = info.fileNs;
    // Every value or member name this file declares (M16 shadow guard), the names of the ordinary (non-extension) methods it declares (m27 guard), and the scope of every node (the namespaces and types around it, the type parameters in scope...), read on one walk down the tree instead of by climbing from each node. See `collectDeclaredNames`.
    const { declaredNames, typeOnlyNames, methodNames, openTypes, typedNames, scopes, fileLocalTypes } = collectDeclaredNames(file.tree.rootNode, fileNs);
    const scopeOf = (node) => scopes.get(node.id);
    const nsChain = (node) => namespaceChain(fileNs, scopeOf(node).ns);
    const refs = [];
    /** The declaration keys of the types around `node`, innermost first (`['App.Outer+Inner', 'App.Outer']`), or undefined outside every type: C# reads the nested types of each enclosing type, from every part of a partial type, before any namespace, alias or using (spec §7.6.1, §12.8.4). Read once per type and namespace. */
    const typesMemo = new Map();
    const enclosingTypes = (node) => {
        const chain = scopeOf(node).bodyChain;
        if (chain === '')
            return {};
        const ns = nsChain(node)[0];
        const memoKey = `${ns ?? ''}\0${chain}`;
        let types = typesMemo.get(memoKey);
        if (types === undefined) {
            const parts = chain.split('+');
            types = [];
            for (let i = parts.length; i >= 1; i--) {
                const type = parts.slice(0, i).join('+');
                types.push(ns === undefined ? type : `${ns}.${type}`);
            }
            typesMemo.set(memoKey, types);
        }
        return { types: types.slice() };
    };
    // A node id is recorded here once its TYPE reference has been emitted, so a later, broader
    // walk visit (e.g. the generic outermost-qualified_name pass) never re-emits the same node.
    const emittedIds = new Set();
    // While `capturing`, a type node is read without being recorded: the reference it gives is taken aside (`describeType`) and the walk still emits the node in its own place.
    let capturing = false;
    const emitted = { has: (id) => !capturing && emittedIds.has(id), add: (id) => void (capturing || emittedIds.add(id)) };
    // The member accesses a pattern has read whole as the dotted type they spell: the walk reads nothing more in them.
    const readAsType = new Set();
    // A simple name the file declares as a value and not only as a type: where an expression could name a constant or a type, the file's own value is what such a name finds.
    const namesValue = (name) => declaredNames.has(name) && !typeOnlyNames.has(name);
    /** True when the value `name` names at `at` may be of the type of its own name, which C# then lets the name read as too (spec §12.8.7.2, `Status == Status.Active` beside `public Status Status`): every declaration of it in the nearest scope around `at` writes a type of that very name, or has a type C# infers. A nullable `Status?` is not read so: of a value type it is `Nullable<Status>`, a type of another name. */
    const mayBeOfItsType = (name, at) => {
        const inScope = (typedNames.get(name) ?? []).filter((e) => at >= e.start && at < e.end);
        if (inScope.length === 0)
            return false;
        const size = Math.min(...inScope.map((e) => e.end - e.start));
        return inScope.filter((e) => e.end - e.start === size).every((e) => e.inferred === true || (e.type !== null && simpleTypeName(e.type) === name));
    };
    // The node each negated pattern is the pattern of, through any `not` between them (see the constant pattern).
    const negatedTests = new Map();
    // The member paths of extended property patterns (`{ Order.Id: 3 }`): names of members of the value tested, which the walk never reads as a receiver.
    const memberPaths = new Set();
    // The lists and the receiver types the descriptors name by place (see `CsharpExtract.lists` and `receiverTypes`).
    const lists = [];
    const listPlaces = new Map();
    const listPlace = (list) => {
        const key = list.join('\n');
        let place = listPlaces.get(key);
        if (place === undefined)
            listPlaces.set(key, (place = lists.push(list) - 1));
        return place;
    };
    const receiverTypes = [];
    const receiverTypePlaces = new Map();
    /** The types around `node` in which its first name may be a member this file does not show (see the `receiver` descriptor's `members`). */
    const membersAround = (node) => {
        const members = (enclosingTypes(node).types ?? []).filter((t) => openTypes.has(t));
        return members.length === 0 ? {} : { members: listPlace(members) };
    };
    /** True when `node` sits inside a `nameof(…)` operand — a string producer, never a dependency. */
    const insideNameof = (node) => scopeOf(node).nameof;
    /** True when a call's receiver is a VALUE rather than a type name: its leftmost element is a
     *  name this file declares, `this`, or any non-name expression (a call result, `new`, a literal,
     *  an index…). An undeclared leftmost identifier reads as a type (a static call, handled as a
     *  `receiver`); `base.X()` and a predefined/generic/qualified type receiver are never instances. */
    const instanceLikeReceiver = (receiver) => {
        let cur = receiver;
        while (cur.type === 'member_access_expression')
            cur = cur.childForFieldName('expression');
        if (cur.type === 'identifier')
            return declaredNames.has(cur.text);
        return !NON_INSTANCE_RECEIVERS.has(cur.type);
    };
    /** The method name of an extension-method-shaped call `value.Name(…)` / `value?.Name(…)`, or
     *  undefined when the call cannot be an in-repo extension-method call worth resolving. */
    /** The reference the written type `typeNode` is, taken aside from the walk, or undefined when it names no type of its own (a predefined type, an array, a tuple, a type parameter). A nullable `T?` is its `T`. */
    const describeType = (typeNode) => {
        const named = typeNode.type === 'nullable_type' ? typeNode.childForFieldName('type') : typeNode;
        if (!NAMESPACE_NODE_TYPES.has(named.type))
            return undefined;
        const before = refs.length;
        capturing = true;
        emitTypeNode(named);
        capturing = false;
        const described = refs[before];
        refs.length = before;
        return described;
    };
    /** What an `ext` descriptor says of its receiver: the receiver's written type, and the call's counts and the types around it where a receiver type will be asked. */
    /** The place in `receiverTypes` of the written type `typeNode` (-1 when it names no type of its own), described once for every call that reads it. */
    const typePlace = (typeNode) => {
        let place = receiverTypePlaces.get(typeNode.id);
        if (place === undefined) {
            const described = describeType(typeNode);
            place = described === undefined ? -1 : receiverTypes.push(described) - 1;
            receiverTypePlaces.set(typeNode.id, place);
        }
        return place;
    };
    const memberTypePlaces = new Map();
    /** What the file says of the type of one argument (see the `ext` descriptor's `argTypes`), or null. */
    const argumentType = (expr) => {
        // An argument without an expression of its own (`F(default)`, a parser recovery) says nothing.
        if (expr === null)
            return null;
        if (expr.type === 'identifier') {
            const at = expr.startIndex;
            const inScope = (typedNames.get(expr.text) ?? []).filter((e) => at >= e.start && at < e.end);
            if (inScope.length === 0)
                return null;
            const size = Math.min(...inScope.map((e) => e.end - e.start));
            const nearest = inScope.filter((e) => e.end - e.start === size);
            // One declaration in the nearest scope, with a type of its own: two of one name there leave the argument's type open.
            // A constant converts by its value (`const int Max = 5` to `byte`), so its written type says nothing certain of the parameters that take it.
            if (nearest.length !== 1 || nearest[0].type === null || nearest[0].constant === true)
                return null;
            const type = nearest[0].type.type === 'nullable_type' ? nearest[0].type.childForFieldName('type') : nearest[0].type;
            // `dynamic` is bound at run time, whatever the grammar reads the word as.
            if (type.text === 'dynamic')
                return null;
            if (type.type === 'predefined_type')
                return type.text;
            const place = typePlace(type);
            return place === -1 ? null : place;
        }
        if (expr.type !== 'member_access_expression')
            return null;
        // A member read through a type name: every name but the last spells the type.
        const segments = dottedName(expr)?.split('.');
        if (segments === undefined || declaredNames.has(segments[0]) || isTypeParameterInScope(segments[0], scopeOf(expr)))
            return null;
        const ref = segments.slice(0, -1).join('.');
        if (namesOwnProgram(ref))
            return null;
        const scope = scopeOf(expr);
        const memoKey = `${ref}\0${scope.ns?.decl.startIndex ?? -1}\0${scope.bodyChain}`;
        let place = memberTypePlaces.get(memoKey);
        if (place === undefined)
            memberTypePlaces.set(memoKey, (place = receiverTypes.push({ kind: 'plain', ref, line: lineOf(expr), rooted: false, enclosingNs: nsChain(expr), at: expr.startIndex, ...enclosingTypes(expr) }) - 1));
        const holders = membersAround(expr).members;
        return holders === undefined ? [place] : [place, holders];
    };
    /** The written types of a call's arguments (see the `ext` descriptor's `argTypes`), or nothing where the file writes none, or the call names an argument. */
    const argumentTypes = (inv) => {
        const argTypes = [];
        for (const arg of inv.childForFieldName('arguments').namedChildren) {
            if (arg.type !== 'argument')
                continue;
            if (arg.childForFieldName('name') !== null)
                return {};
            argTypes.push(hasTokenChild(arg, 'ref') || hasTokenChild(arg, 'out') || hasTokenChild(arg, 'in') ? null : argumentType(arg.namedChild(0)));
        }
        while (argTypes.length > 0 && argTypes[argTypes.length - 1] === null)
            argTypes.pop();
        return argTypes.length === 0 ? {} : { argTypes };
    };
    const extensionReceiver = (inv, call) => {
        const receiver = receiverType(call.receiver);
        // The counts alone say which extension methods can take the call; a count of zero is left out.
        if (receiver.on === undefined && receiver.self === undefined && call.member?.direct !== true)
            return { ...(call.args > 0 ? { args: call.args } : {}), ...(call.typeArgs > 0 ? { typeArgs: call.typeArgs } : {}) };
        const from = enclosingTypes(inv).types;
        return { args: call.args, typeArgs: call.typeArgs, ...argumentTypes(inv), ...(from === undefined ? {} : { from: listPlace(from) }), ...receiver };
    };
    /** What the file says of the type of a call's receiver (see the `ext` descriptor): the enclosing type for `this`, the written types of the nearest declarations of a name for an identifier or `this.name`, or nothing where no type is written. */
    const receiverType = (receiver) => {
        if (receiver.type === 'this') {
            const self = enclosingTypes(receiver).types?.[0];
            return self === undefined ? {} : { self };
        }
        const viaThis = receiver.type === 'member_access_expression' && receiver.childForFieldName('expression').type === 'this';
        const nameNode = viaThis ? receiver.childForFieldName('name') : receiver;
        if (nameNode.type !== 'identifier')
            return {};
        const at = receiver.startIndex;
        const inScope = (typedNames.get(nameNode.text) ?? []).filter((e) => at >= e.start && at < e.end && (!viaThis || e.member));
        if (inScope.length === 0)
            return {};
        // The nearest scope that declares the name decides; where it declares the name more than once, every written type counts, and one without a written type leaves the receiver unknown.
        const size = Math.min(...inScope.map((e) => e.end - e.start));
        const nearest = inScope.filter((e) => e.end - e.start === size);
        const on = [];
        for (const e of nearest) {
            if (e.type === null)
                return {};
            const place = typePlace(e.type);
            if (place === -1)
                return {};
            on.push(place);
        }
        return { on };
    };
    const extensionCall = (inv) => {
        const fn = inv.childForFieldName('function');
        let nameNode;
        let receiver;
        if (fn.type === 'member_access_expression') {
            nameNode = fn.childForFieldName('name');
            receiver = fn.childForFieldName('expression');
        }
        else if (fn.type === 'conditional_access_expression') {
            // `value?.Name(…)`; a binding holding an ERROR is a parser recovery, never read as a call.
            const binding = findChild(fn, 'member_binding_expression');
            if (binding === null || findChild(binding, 'ERROR') !== null)
                return undefined;
            nameNode = binding.childForFieldName('name');
            receiver = fn.childForFieldName('condition');
        }
        else {
            return undefined;
        }
        // `value.Name<T>(…)` names the method by the generic's base identifier.
        const name = (nameNode.type === 'generic_name' ? findChild(nameNode, 'identifier') : nameNode).text;
        if (OBJECT_MEMBER_NAMES.has(name) || methodNames.has(name))
            return undefined;
        const args = inv.childForFieldName('arguments').namedChildren.filter((a) => a.type === 'argument').length;
        const typeArgs = nameNode.type === 'generic_name' ? arityOf(findChild(nameNode, 'type_argument_list').text) : 0;
        // `this.<name>` with a name this file declares as no member: a member of another part of the type, or an inherited one, whose written type only the resolver can read.
        if (receiver.type === 'member_access_expression' && receiver.childForFieldName('expression').type === 'this') {
            const member = receiver.childForFieldName('name');
            const at = receiver.startIndex;
            const own = enclosingTypes(receiver).types?.[0];
            if (member.type === 'identifier' && own !== undefined && openTypes.has(own) && !(typedNames.get(member.text) ?? []).some((e) => e.member && at >= e.start && at < e.end)) {
                return { name, receiver, args, typeArgs, member: { types: listPlace([own]), name: member.text, direct: true, own: true } };
            }
        }
        if (instanceLikeReceiver(receiver))
            return { name, receiver, args, typeArgs };
        // A first name the file does not declare reads as a type, unless a type around the call has a member of that name in another part or from a base class: then the receiver is a value after all, which only the resolver can tell.
        let root = receiver;
        while (root.type === 'member_access_expression')
            root = root.childForFieldName('expression');
        const types = root.type === 'identifier' && !isTypeParameterInScope(root.text, scopeOf(root)) ? membersAround(root).members : undefined;
        return types === undefined ? undefined : { name, receiver, args, typeArgs, member: { types, name: root.text, direct: root.id === receiver.id } };
    };
    // In a file of top-level statements, a bare `Program` (and `Program.X`) names that file's own implicit class: C# finds it in the global namespace before any using or any other project's type, so such a reference binds nothing else and is not emitted. A reference from inside a namespace block of the same file, where a nearer `Ns.Program` could win, is dropped too (silence, never a wrong edge).
    const ownsProgram = firstTopLevelStatement(file.tree.rootNode) !== undefined;
    const namesOwnProgram = (ref) => ownsProgram && (ref === 'Program' || ref.startsWith('Program.'));
    /** Emit a plain reference descriptor (alias-unresolved). `enclosingNs` is precomputed from the
     *  node before the tree is destroyed; the alias/using expansion happens later, on assembly. */
    const pushRef = (ref, node, line, rooted = false, around = {}) => {
        if (namesOwnProgram(ref))
            return;
        refs.push({
            kind: 'plain',
            ref,
            line,
            rooted,
            enclosingNs: nsChain(node),
            at: node.startIndex,
            ...(rooted ? {} : enclosingTypes(node)),
            ...around,
        });
    };
    /** Emit an attribute descriptor (the two-reading `[Foo]`/`[FooAttribute]` group). */
    const pushAttribute = (written, suffixed, node, line, rooted = false, alias) => {
        refs.push({
            kind: 'attr',
            written,
            suffixed,
            line,
            enclosingNs: nsChain(node),
            at: node.startIndex,
            rooted,
            ...(alias !== undefined ? { alias } : {}),
            ...(rooted || alias !== undefined ? {} : enclosingTypes(node)),
        });
    };
    /**
     * Emit references for every NAMED type a TYPE node carries, descending the type-constructor
     * shapes (generics, arrays, nullables, tuples) to their leaf named types. A bare `identifier`
     * or a `qualified_name` is one reference; a `generic_name`'s BASE name and each of its type
     * ARGUMENTS are references (an external container like `List`/`Task` resolves to nothing, so
     * it manufactures no edge); an
     * `array_type`/`nullable_type` unwraps to its element type; a `tuple_type` descends each
     * element. `predefined_type` (int, string, void, object…) and `implicit_type` (`var`) carry
     * no named dependency and are skipped.
     */
    const emitTypeNode = (typeNode) => {
        if (typeNode === null)
            return;
        switch (typeNode.type) {
            case 'identifier': {
                if (emitted.has(typeNode.id))
                    return;
                emitted.add(typeNode.id);
                if (isTypeParameterInScope(typeNode.text, scopeOf(typeNode)))
                    return; // `T x;`, `GetRequiredService<T>()` inside `M<T>()` name the type parameter
                pushRef(typeNode.text, typeNode, lineOf(typeNode));
                return;
            }
            case 'qualified_name': {
                if (emitted.has(typeNode.id))
                    return;
                emitted.add(typeNode.id);
                emitQualified(typeNode);
                return;
            }
            case 'alias_qualified_name': {
                // `global::A.B` rooted reference (R12): resolve the right side from the global root.
                const aliasField = typeNode.childForFieldName('alias');
                if (aliasField !== null && aliasField.text === 'global') {
                    if (emitted.has(typeNode.id))
                        return;
                    emitted.add(typeNode.id);
                    // `global::Settings` / `global::Box<T>`: the one name is looked up in the global namespace only, never in an enclosing namespace or a using, and no type parameter shadows it, so it is a rooted reference; the type arguments are ordinary references.
                    const nameField = typeNode.childForFieldName('name'); // an alias-qualified name always has its name
                    const generic = nameField.type === 'generic_name';
                    pushRef(generic ? genericKey(nameField) : nameField.text, typeNode, lineOf(typeNode), true);
                    if (generic)
                        emitTypeArguments(nameField);
                    return;
                }
                // `S::Tail` where `S` is an in-file `using S = N;` namespace alias (B5): the leftmost
                // `S` is rewritten to its aliased FQN ON ASSEMBLY (the merged alias map decides emit-or-
                // not — an extern/unknown alias is dropped → R13 silence). The descriptor is emitted
                // UNCONDITIONALLY here, alias-unresolved; assembly drops it when the alias is absent.
                // (The original's conditional `emitted.add` here is unobservable — an
                // `alias_qualified_name` node is only ever reached once via `emitTypeNode`.)
                if (aliasField !== null) {
                    const nameField = typeNode.childForFieldName('name');
                    if (nameField !== null) {
                        // `S::Gen<int>`: the tail is the generic's base name, and its type arguments are references of their own (188).
                        const generic = nameField.type === 'generic_name' ? nameField : null;
                        refs.push({
                            kind: 'alias',
                            aliasName: aliasField.text,
                            tail: generic !== null ? genericKey(generic) : stripTypeArguments(stripGlobalQualifier(nameField.text)),
                            line: lineOf(typeNode),
                            enclosingNs: nsChain(typeNode),
                            at: typeNode.startIndex,
                        });
                        if (generic !== null)
                            emitTypeArguments(generic);
                    }
                }
                return;
            }
            case 'generic_name': {
                // The generic's BASE name is a type reference of its own (`Repository<Order>` depends on
                // `Repository` as much as on `Order`), resolved like a bare identifier. An external
                // container (`List`, `Task`, `Dictionary`) resolves to no in-repository declaration, so it stays
                // silent by the ordinary fail-to-silence rule. The type arguments are descended as before.
                if (emitted.has(typeNode.id))
                    return;
                emitted.add(typeNode.id);
                pushRef(genericKey(typeNode), typeNode, lineOf(typeNode));
                emitTypeArguments(typeNode);
                return;
            }
            case 'array_type':
            case 'nullable_type':
            case 'pointer_type':
            case 'ref_type': {
                emitTypeNode(typeNode.childForFieldName('type'));
                return;
            }
            case 'tuple_type': {
                for (const el of typeNode.namedChildren) {
                    if (el !== null && el.type === 'tuple_element')
                        emitTypeNode(el.childForFieldName('type'));
                }
                return;
            }
            case 'function_pointer_type': {
                // `delegate*<Order, ref Item, Result>`: each parameter's type and the return type.
                for (const el of typeNode.namedChildren) {
                    if (el !== null && el.type === 'function_pointer_parameter')
                        emitTypeNode(el.childForFieldName('type'));
                }
                emitTypeNode(typeNode.childForFieldName('returns'));
                return;
            }
            default:
                // predefined_type / implicit_type / unrecognized → no named dep.
                return;
        }
    };
    /** Descend the type arguments of one `generic_name` (each argument is its own reference). */
    function emitTypeArguments(generic) {
        const args = findChild(generic, 'type_argument_list'); // a generic_name always has its argument list
        for (const a of args.namedChildren)
            emitTypeNode(a);
    }
    /**
     * Emit one `qualified_name` reference. A qualified name that carries generic segments
     * (`Shop.Core.Repository<int>`, `Outer<int>.Inner`) is referenced by its PLAIN dotted name — the
     * type-argument lists stripped (`Shop.Core.Repository`, `Outer.Inner`), because declaration keys
     * carry no arity — and every type-argument list inside it is descended as its own references.
     * Without the strip the written text, `<…>` included, could never match a declaration key.
     */
    function emitQualified(q) {
        const line = lineOf(q);
        const rooted = q.text.startsWith('global::');
        const parts = qualifiedNameParts(q);
        if (parts.alias !== undefined) {
            // `S::Core.Order` (188): the leftmost `S` is a using alias, rewritten on assembly to the namespace it names; an alias the map does not bind (an extern alias, `Lib::A.B`) is dropped there (R13).
            refs.push({ kind: 'alias', aliasName: parts.alias, tail: parts.name, line, enclosingNs: nsChain(q), at: q.startIndex });
        }
        else {
            pushRef(parts.name, q, line, rooted);
        }
        for (const g of parts.generics)
            emitTypeArguments(g);
    }
    /**
     * Emit the type a member-access EXPRESSION spells where only a type can stand (`Shop.Core.Customer`, `global::Shop.Customer`, `Shop.Core.Repo<int>`, `Outer<int>.Inner`: the grammar's reading of an unnamed tuple element beside a named one). The reference is the plain dotted name with every type-argument list stripped, rooted when it starts with `global::`, and each type-argument list is descended as references of its own. A chain led by a using alias (`S::Core.Customer`, which the grammar reads as a member access over `S::Core`) is the alias-qualified type it spells: its tail is rewritten on assembly onto the namespace the alias names, as a qualified name's is, and an alias the map does not bind (an extern alias) gives nothing. A chain that starts with a type parameter in scope (invalid C#, CS0704) emits nothing, and so does any other shape. `tail` are names the dotted name goes on with past `access`, where the grammar has torn it apart (see the constant pattern).
     */
    function emitMemberAccessType(access, asReceiver = false, tail = []) {
        const segs = [];
        const generics = [];
        let rooted = false;
        let alias;
        const collect = (n) => {
            switch (n.type) {
                case 'identifier':
                    segs.push(n.text);
                    return true;
                case 'generic_name':
                    segs.push(genericKey(n));
                    generics.push(n);
                    return true;
                case 'member_access_expression':
                    return collect(n.childForFieldName('expression')) && collect(n.childForFieldName('name'));
                case 'alias_qualified_name': {
                    // The leftmost part of the chain: `global::` roots it, any other alias leads the tail it is rewritten onto.
                    const aliasText = n.childForFieldName('alias').text;
                    if (aliasText === 'global')
                        rooted = true;
                    else
                        alias = aliasText;
                    return collect(n.childForFieldName('name'));
                }
                default:
                    return false;
            }
        };
        if (!collect(access) || !tail.every(collect) || (!rooted && alias === undefined && isTypeParameterInScope(segs[0], scopeOf(access))))
            return false;
        const line = lineOf(access);
        if (alias !== undefined)
            refs.push({ kind: 'alias', aliasName: alias, tail: segs.join('.'), line, enclosingNs: nsChain(access), at: access.startIndex });
        else if (asReceiver) {
            if (namesOwnProgram(segs[0]))
                return true;
            refs.push({ kind: 'receiver', chain: segs, line, enclosingNs: nsChain(access), at: access.startIndex, rooted, ...(rooted ? {} : { ...enclosingTypes(access), ...membersAround(access) }) });
        }
        else
            pushRef(segs.join('.'), access, line, rooted);
        for (const g of generics)
            emitTypeArguments(g);
        return true;
    }
    /** A simple name the file does not declare as a value, where a pattern binds it as an expression first (see the constant pattern): the type it reads as, unless a type around it holds a member of that name this file does not show, in another part or from a base class, which is then what the name binds. */
    function emitPatternName(name) {
        emitted.add(name.id);
        if (isTypeParameterInScope(name.text, scopeOf(name)))
            return;
        pushRef(name.text, name, lineOf(name), false, membersAround(name));
    }
    /** The subpatterns of a positional pattern the grammar reads as a tuple expression (see the constant pattern). A subpattern after a name (`(Item1: Order, _)`) is the argument's last child. */
    function readPositionalElements(tuple) {
        for (const arg of tuple.namedChildren) {
            if (arg.type !== 'argument')
                continue;
            const e = arg.namedChild(arg.namedChildCount - 1);
            if (e.type === 'tuple_expression')
                readPositionalElements(e);
            else if (e.type === 'identifier') {
                if (e.text !== '_' && !namesValue(e.text))
                    emitPatternName(e);
            }
            else if (e.type === 'generic_name' || e.type === 'qualified_name' || e.type === 'alias_qualified_name')
                emitTypeNode(e);
            else if (e.type === 'member_access_expression' && emitMemberAccessType(e, true))
                readAsType.add(e.id);
        }
    }
    /** A qualified name's plain dotted name, its type-argument lists stripped (`Shop.Core.Repository<int>` → `Shop.Core.Repository`, because declaration keys carry no arity), the using alias that leads it (`S::Core.Order` → `S`, with the tail `Core.Order`; a `global::` qualifier is not an alias and is stripped), and its generic segments, whose type arguments are references of their own. */
    function qualifiedNameParts(q) {
        const segs = [];
        const generics = [];
        let alias;
        const collect = (n) => {
            if (n.type === 'qualified_name') {
                collect(n.childForFieldName('qualifier'));
                collect(n.childForFieldName('name'));
            }
            else if (n.type === 'generic_name') {
                segs.push(genericKey(n));
                generics.push(n);
            }
            else if (n.type === 'alias_qualified_name') {
                // `global::A.B<T>` resolves from the root (R12); any other alias qualifier is the using alias the tail follows.
                const aliasText = n.childForFieldName('alias').text;
                if (aliasText !== 'global')
                    alias = aliasText;
                collect(n.childForFieldName('name'));
            }
            else {
                segs.push(n.text); // identifier
            }
        };
        collect(q);
        return { name: segs.join('.'), alias, generics };
    }
    /** True when `access` is compared with or assigned to the bare value `name` (`Status == Status.Active`, `Status = Status.Done`). Beside a value of the type of its own name, C# reads the member through the type when it is static and through the value when it is not (spec §12.8.7.2), which the file does not say. Compared with or assigned to the value itself, the member has the value's type, the shape of an enum member or a constant of that type; a member of that type read anywhere else may be an instance one (`Season.ProviderIds`, `Status.ToString()`), which names the value, so there the value hides the type. An instance member of the value's own type in this shape (`Node = Node.Next`) is the one false reading this allows. */
    function besideItself(access, name, around) {
        const op = around.type === 'binary_expression' || around.type === 'assignment_expression' ? around.childForFieldName('operator').type : '';
        if (op !== '==' && op !== '!=' && op !== '=')
            return false;
        const left = around.childForFieldName('left');
        const other = left.id === access.id ? around.childForFieldName('right') : left;
        return other.type === 'identifier' && other.text === name;
    }
    /** The last simple name of a written type that names one non-generic type (`Status`, `Model.Status`, `global::Status`), or undefined. */
    function simpleTypeName(type) {
        if (type.type === 'identifier')
            return type.text;
        const last = type.type === 'qualified_name' || type.type === 'alias_qualified_name' ? type.childForFieldName('name') : null;
        return last !== null && last.type === 'identifier' ? last.text : undefined;
    }
    /** The first child of the given type, or null. */
    function findChild(node, childType) {
        for (const c of node.namedChildren) {
            if (c !== null && c.type === childType)
                return c;
        }
        return null;
    }
    /** Emit one named type written in a using directive's target as the directive reads it (a `target` descriptor): in the namespace body that holds the directive, nearest namespace first, no using directive or alias of that body taking part. A bare `Program` in a file of top-level statements names that file's own class and is not emitted, as in `pushRef`. */
    const pushTarget = (name, directive, line) => {
        if (namesOwnProgram(name))
            return;
        const outer = outerUsings(info, scopeOf(directive));
        refs.push({ kind: 'target', fqn: name, line, enclosingNs: directiveBodyChain(info, directive, scopeOf(directive)), at: directive.startIndex, ...(outer.length > 0 ? { outer } : {}) });
    };
    /**
     * Emit every named type of a type written in a using directive's target, each read where the directive reads its target (C# spec §14.5.2): a bare, qualified or generic name is one `target` reference, a generic's type arguments are references of their own read the same way, and an array, pointer or nullable type and each tuple element are descended to their named types (C# 12 lets an alias name any type; the tuple element labels are not types). A name written after `global::` is rooted. A name written after a using alias (`S::A.B`) gives nothing: an alias of the same body never applies to a directive, and an alias of an outer body or an extern alias is not read (a silence); its type arguments still give theirs.
     */
    function emitDirectiveType(typeNode, directive) {
        const line = lineOf(typeNode);
        switch (typeNode.type) {
            case 'identifier':
                pushTarget(typeNode.text, directive, line);
                return;
            case 'generic_name':
                pushTarget(genericKey(typeNode), directive, line);
                emitDirectiveArguments(typeNode, directive);
                return;
            case 'qualified_name':
            case 'alias_qualified_name': {
                const parts = qualifiedNameParts(typeNode);
                if (parts.alias === undefined) {
                    if (typeNode.text.startsWith('global::'))
                        pushRef(parts.name, typeNode, line, true);
                    else
                        pushTarget(parts.name, directive, line);
                }
                for (const g of parts.generics)
                    emitDirectiveArguments(g, directive);
                return;
            }
            case 'array_type':
            case 'nullable_type':
            case 'pointer_type':
                emitDirectiveType(typeNode.childForFieldName('type'), directive);
                return;
            case 'tuple_type':
                for (const el of typeNode.namedChildren) {
                    if (el.type === 'tuple_element')
                        emitDirectiveType(el.childForFieldName('type'), directive);
                }
                return;
            default:
                // predefined_type / function_pointer_type / unrecognized → no named type.
                return;
        }
    }
    /** The type arguments of one `generic_name` in a directive's target, each read as the directive reads its target. */
    function emitDirectiveArguments(generic, directive) {
        for (const arg of findChild(generic, 'type_argument_list').namedChildren)
            emitDirectiveType(arg, directive);
    }
    // ── `using static N.C;` / `global using static N.C;` TARGET edge (A8/A11) ────────────────
    // The directive imports the static MEMBERS of the concrete type `N.C`; the type itself is a real dependency of this file (never a namespace prefix: a sibling `N.Baz` is never imported). C# resolves it as a using alias target (spec §14.5.4, §14.5.2), so it is read where the directive stands: a directive below `namespace App;` or inside a namespace block reads `App.N.C` before `N.C`, one in the compilation unit reads from the global namespace, and no using directive beside it takes part. A generic type (`using static Repo<Order>;`) gives the edge to `Repo` and to each type argument. Emitted FIRST so the descriptor order, and thus the final edge order, is kept.
    const directives = outermostOfType(file.tree.rootNode, 'using_directive');
    for (const node of directives) {
        if (!hasTokenChild(node, 'static'))
            continue;
        const target = node.namedChildren.find((c) => c !== null && NAMESPACE_NODE_TYPES.has(c.type));
        if (target !== undefined && target !== null)
            emitDirectiveType(target, node);
    }
    // ── The using alias target and the named types embedded in it (R7 + A6) ─────────────────
    // The alias TARGET: `using F = A.B.Foo;` gives the edge to its type whether or not any line uses F, as `using static` does. A generic target (`using R = A.Repo<Order>;`) gives the edge to its container, the type arguments stripped as the alias map strips them, and each type argument gives its own; C# 12 lets the target be any type (a tuple `(int, Mod.Customer)`, an array `Mod.Order[]`, a pointer, a nullable value), and each named type embedded in it is a reference. Every one of them is read where the directive reads its target (`emitDirectiveType`): a directive below `namespace App;` or inside a namespace block reads `App.Repo` before `Repo`, one in the compilation unit reads from the global namespace, and no using directive beside it takes part, each farther reading behind the nearer names the lookup would stop at.
    for (const node of directives) {
        const aliasName = node.childForFieldName('name');
        if (aliasName === null)
            continue; // not an alias directive
        const target = node.namedChildren.find((c) => c !== null && c.id !== aliasName.id);
        if (target === undefined || target === null)
            continue;
        // A plain name (`using M = Models;`, `using F = A.B.Foo;`) may name a namespace as much as a type, and a nearer namespace or type of its first name, which the lookup stops at, decides before any farther reading (`namespace App; using M = Models;` with a namespace `App.Models` and a global type `Models` names the namespace): each farther reading carries those nearer names (`shadow`), so the resolver voids it where the repository declares one.
        emitDirectiveType(target, node);
    }
    walkWithParent(file.tree.rootNode, (node, parentOf) => {
        // The node's type is read once: the visitor compares it many times, for every node of the file.
        const type = node.type;
        // Do NOT descend into directive/declaration HEADERS — their dotted names are the
        // imported namespace or the declared namespace name, not a symbol USE.
        if (type === 'using_directive' || type === 'file_scoped_namespace_declaration') {
            return false;
        }
        if (type === 'namespace_declaration') {
            const nameField = node.childForFieldName('name');
            if (nameField !== null)
                return undefined; // continue into the body for real uses
        }
        // ── Type-bearing positions (descend the type node to its named leaf types) ────────────
        // Field / property / local variable type.
        if (type === 'variable_declaration') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined; // keep descending — initializers may carry more references
        }
        // Parameter type.
        if (type === 'parameter') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // Method / property / operator / indexer / delegate return type.
        if (type === 'method_declaration' ||
            type === 'property_declaration' ||
            type === 'delegate_declaration' ||
            type === 'operator_declaration' ||
            type === 'indexer_declaration' ||
            type === 'conversion_operator_declaration' ||
            type === 'event_declaration') {
            emitTypeNode(node.childForFieldName('type') ?? node.childForFieldName('returns'));
            return undefined;
        }
        // Local-function RETURN type (E17): `Foo Helper(Bar b) {…}`. The `type` field is the return
        // type; the parameter types are `parameter` nodes handled above. (An explicitly-typed lambda
        // parameter is also a `parameter` node — already covered — so the lambda needs no own case.)
        if (type === 'local_function_statement') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // `catch (FooException e)` exception type (E18). The `catch_declaration` `type` field is the
        // exception type; the `name` field (the bound variable) is NOT a type reference.
        if (type === 'catch_declaration') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // typeof(X) / sizeof(X) / default(X).
        if (type === 'typeof_expression' ||
            type === 'sizeof_expression' ||
            type === 'default_expression') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // `x as X` (right field) and cast `(X)x` (type field).
        if (type === 'as_expression') {
            emitTypeNode(node.childForFieldName('right'));
            return undefined;
        }
        if (type === 'cast_expression') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // `is X` patterns: `o is X x` (declaration_pattern) / `o is X` (recursive_pattern) carry a
        // type; the bare-constant form `o is Z` is a constant_pattern over an identifier expression.
        if (type === 'declaration_pattern' || type === 'recursive_pattern') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // An extended property pattern (`x is { Order.Id: 3 }`, C# 10) is `x is { Order: { Id: 3 } }`: its path before the colon names a member of the value tested, then a member of that member, and no name of it is looked up in scope, so a type named like its first member is not what it names (spec §11.2.7). The grammar reads the path as a member access, the one child of a subpattern that is no pattern and no simple name; nothing in it is read. The pattern after the colon is read as any pattern is.
        if (type === 'subpattern') {
            const path = node.child(0);
            if (path.type === 'member_access_expression')
                memberPaths.add(path.id);
            return undefined;
        }
        // The is test a negated pattern stands in, through any `not` between them, for the constant pattern under it (`x is not App`).
        if (type === 'negated_pattern') {
            const above = parentOf();
            negatedTests.set(node.id, above.type === 'negated_pattern' ? negatedTests.get(above.id) : above);
            return undefined;
        }
        if (type === 'constant_pattern') {
            // `o is Z` — Z is an expression that, in a pattern position, names a type (or a constant).
            // Emit it as a candidate (a type reference if Z is a type; silence otherwise).
            const whole = node.namedChild(0);
            // In a chain of tests the grammar may read `x is App.Models.Order || x is App.Models.Line` as `(x is App).Models.Order || (x is App).Models.Line`: member accesses on a test, which no C# expression is, since a member access binds tighter than `is`. Each test is of the whole dotted name, read as a lone `x is App.Models.Order` is.
            // `x is not App.Models.Order || x is not App.Models.Line` tears the same way, with the constant under the negated pattern: the test is the one around the `not`.
            const above = parentOf();
            const test = above.type === 'negated_pattern' ? negatedTests.get(above.id) : above;
            const accessed = test.type === 'is_pattern_expression' ? scopeOf(test).access : null;
            if (accessed !== null && whole !== null) {
                const tail = [];
                for (let a = accessed; a !== null; a = a.outer)
                    tail.push(a.node.childForFieldName('name'));
                if (emitMemberAccessType(whole, true, tail))
                    return false;
            }
            let expr = whole;
            // The grammar takes all that follows `is` for the pattern's expression, so `x is A || x is B` is the pattern `A || (x is B)` and `x is A && x is B || x is C` the pattern `(A && …) || (x is C)`. An operator that binds looser than `is` ends the pattern in the language, so the name at the head of such a chain is the pattern: a type test, as a lone `x is A` is. The rest of the chain is read as it stands.
            while (expr !== null && expr.type === 'binary_expression' && TESTS_END_BEFORE.has(expr.childForFieldName('operator').type)) {
                expr = expr.childForFieldName('left');
            }
            // A simple name straight after `is` is the is-type operator, which C# binds as a type first and as a constant only where no type of the name is found. Any other pattern (`Config =>`, `case Config:`, `not Config`, `Config or …`, `(Config)`) binds it as an expression first, so a value the file declares of that name is what it tests.
            if (expr !== null && expr.type === 'identifier' && above.type !== 'is_pattern_expression' && namesValue(expr.text))
                return undefined;
            // Such a pattern finds a member of a type around it, inherited ones included, before any namespace too, so a name the file does not declare is a type only where no such member is (`case Order:` in a class whose base declares a constant `Order`).
            if (expr !== null && expr.type === 'identifier' && above.type !== 'is_pattern_expression')
                emitPatternName(expr);
            else if (expr !== null && (expr.type === 'identifier' || expr.type === 'qualified_name' || expr.type === 'generic_name' || expr.type === 'alias_qualified_name'))
                emitTypeNode(expr);
            // A dotted name or a name with type arguments inside a dotted one (`o is App.Models.Order`, `Models.Order =>`, `A.B<int>.C`) is a member access to the grammar, and it names a type or a constant of one (`Status.Active`). C# binds its first name first: a type there ends the lookup (a nested type or a constant of it is read through that type), and only a namespace lets the next name be read. It is read as a receiver whose chain is every name, so the first name that binds a type gives the edge to that type and stops, and a type of the same spelling farther out is never reached.
            // The whole name is read here: the accesses inside it are no receivers of their own (read alone, `Data` of `o is Data.Row` would name a type `Data` where the nearer `Data` is a namespace). At the head of a chain (`x is Models.Order || b`) it is read the same way, and the rest of the chain as it stands.
            // A constant pattern names a constant, so a first name the file also declares as a value (`var Status = Make(); x is Status.Active`) is the type there: C# reads it so when the value has the type of that name (spec §12.8.7.2), and in no other case does the pattern compile.
            else if (expr !== null && expr.type === 'member_access_expression' && emitMemberAccessType(expr, true))
                readAsType.add(expr.id);
            // A positional pattern of subpatterns that are all type or constant patterns (`x is (Order, _)`, `x is (Models.Order, 1)`, `(Models.Order, _) =>`) is a constant pattern over a tuple to the grammar. Each element is a subpattern (spec §11.2.5): a type is a type pattern (C# 9), read as a lone pattern's type is, and a name the file declares as a value is the constant it names.
            else if (expr !== null && expr.type === 'tuple_expression')
                readPositionalElements(expr);
            return undefined;
        }
        // `o is Note[]`, `o is Note?`, `o is Pair<A, B>` after `is`: the grammar reads an array or nullable type as the operator's right operand, a type and not a pattern.
        if (type === 'is_expression') {
            emitTypeNode(node.childForFieldName('right'));
            return undefined;
        }
        // The explicit type of a query range variable: `from Row r in xs`, `join Cell c in ys on …`.
        if (type === 'from_clause' || type === 'join_clause') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // Generic constraint `where T : Constraint`.
        if (type === 'type_parameter_constraint') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // Attribute usage `[Foo]` / `[FooAttribute]` / generic `[Foo<Bar>]` (C#11, E9).
        if (type === 'attribute') {
            const nameField = node.childForFieldName('name');
            if (nameField === null || emitted.has(nameField.id))
                return undefined;
            emitted.add(nameField.id);
            // A name written after `global::` (`[global::Foo]`, `[global::A.Foo]`, `[global::Gen<T>]`) is looked up from the global namespace only (R12), never in an enclosing namespace or a using; the right side of `global::` is the attribute's name. After a using alias (`[S::Foo]`, `[S::Gen<T>]`, `[S::Core.Mark]`, `using S = N;`) the rest is the attribute's name in the aliased namespace, rewritten on assembly as a type's `S::Tail` is (B5).
            const rooted = nameField.text.startsWith('global::');
            const aliasField = nameField.type === 'alias_qualified_name' ? nameField.childForFieldName('alias') : null;
            const alias = aliasField !== null && aliasField.text !== 'global' ? aliasField.text : undefined;
            const named = nameField.type === 'alias_qualified_name' ? nameField.childForFieldName('name') : nameField;
            // The C# attribute-naming convention: `[Foo]` may name `Foo` OR `FooAttribute`. Emit both readings as ONE group (the verbatim and the `Attribute`-suffixed form), so the dependency resolves whichever the declaring type is named.
            const emitAttribute = (written, at, via = alias) => {
                // A generic attribute's arity follows the suffix: `[Gen<T>]` reads ``Gen`1`` and ``GenAttribute`1``.
                const tick = written.lastIndexOf('`');
                const [base, arity] = tick > written.lastIndexOf('.') ? [written.slice(0, tick), written.slice(tick)] : [written, ''];
                const last = base.split('.').pop() ?? base;
                const suffixed = last.endsWith('Attribute') ? undefined : `${base}Attribute${arity}`;
                pushAttribute(written, suffixed, at, lineOf(at), rooted, via);
            };
            if (named !== null && named.type === 'identifier')
                emitAttribute(named.text, nameField);
            else if (named !== null && named.type === 'qualified_name') {
                // An attribute behind a qualifier (`[A.Mark]`, `[global::A.Mark]`, `[A.Gen<Order>]`): the attribute is named by its plain dotted name, the `global::` qualifier and the type-argument lists stripped as a qualified type name's are, and each type argument is its own reference. The grammar nests a using alias at the deepest qualifier (`[S::Core.Mark]` is `(S::Core).Mark`), so `parts.alias` is that alias and `parts.name` the dotted name after it (`Core.Mark`), rewritten on assembly onto the aliased namespace, as `S::Core.Order` is in a type position.
                const parts = qualifiedNameParts(named);
                emitAttribute(parts.name, nameField, parts.alias);
                for (const g of parts.generics)
                    emitTypeArguments(g);
            }
            else if (named !== null && named.type === 'generic_name') {
                // C#11 generic attribute `[Foo<Bar>]`: the attribute NAME is the `generic_name`'s base identifier (`Foo`, with the `Foo`/`FooAttribute` convention), and each type ARGUMENT (`Bar`) is its own real type reference.
                emitAttribute(genericKey(named), findChild(named, 'identifier')); // a generic_name always has its identifier
                emitTypeArguments(named);
            }
            return undefined;
        }
        // ── Pre-existing reference forms ──────────────────────────────────────────────────────
        // Qualified references anywhere (outermost qualified_name): static-call receivers,
        // remaining type positions not covered above, etc. Skipped when already emitted by a
        // type-position handler, or when it is a namespace-declaration name, or a nested qualifier.
        if (type === 'qualified_name') {
            if (emitted.has(node.id))
                return undefined;
            const parent = parentOf();
            if (parent !== null && parent.type === 'namespace_declaration') {
                const nm = parent.childForFieldName('name');
                if (nm !== null && nm.id === node.id)
                    return undefined;
            }
            if (parent !== null && parent.type === 'qualified_name')
                return undefined;
            // A `qualified_name` that is itself the `qualifier` of an `alias_qualified_name` is part
            // of a `global::`-rooted name handled at the alias node — skip the bare qualifier.
            if (parent !== null && parent.type === 'alias_qualified_name')
                return undefined;
            emitted.add(node.id);
            emitQualified(node);
            return undefined;
        }
        // C# 14 extension block on a grammar that knows it (M2): `extension(Order order) { … }` —
        // the receiver's type is a type reference. The shipped pre-C# 14 grammar misreads the block
        // as a constructor named `extension`, whose receiver is then an ordinary `parameter` (handled
        // above); this case keeps the edge when the grammar is upgraded to the real node shape.
        if (type === 'receiver_parameter') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // C# 14 null-conditional assignment `h?.Last = new Order();` on the shipped pre-C# 14 grammar:
        // the parser recovers as `h?.<ERROR Last = new> Order(…)`, a member binding whose name is
        // really the created type. Read that exact recovery shape (an ERROR child ending in the `new`
        // keyword, right before the binding's name) as the `new T()` it is. A grammar that knows the
        // form yields a plain object creation instead.
        if (type === 'member_binding_expression') {
            const recoveredNew = node.namedChildren.some((c) => c !== null && c.type === 'ERROR' && c.childCount > 0 && c.child(c.childCount - 1)?.type === 'new');
            const nm = node.childForFieldName('name');
            if (recoveredNew && nm !== null)
                emitTypeNode(nm);
            // A null-conditional generic call `sp?.Get<Ctx>()`: the type arguments, never the method name.
            else if (nm?.type === 'generic_name')
                emitTypeArguments(nm);
            return undefined;
        }
        // Member access through a TYPE name (M16): `Guard.NotNull(o)`, `OrderStatus.Paid`,
        // `Shop.Core.Guard.NotNull(o)`. Handled once, at the innermost access (the one whose receiver
        // is the leftmost identifier). A generic receiver `Result<int>.Ok()` is a type position.
        if (type === 'member_access_expression') {
            if (readAsType.has(node.id) || memberPaths.has(node.id))
                return false;
            const expr = node.childForFieldName('expression');
            // A receiver written after `global::` (`global::Guard.NotNull(o)`, `global::Shop.Core.Guard.NotNull(o)`) is read from the global namespace only (R12): its name, not the alias-qualified node, leads the chain, and no name this file declares shadows it.
            const rootedName = expr !== null && expr.type === 'alias_qualified_name' && expr.childForFieldName('alias').text === 'global' ? expr.childForFieldName('name') : null;
            if (expr !== null && (expr.type === 'generic_name' || rootedName?.type === 'generic_name')) {
                emitTypeNode(expr);
            }
            else if (expr !== null && (rootedName?.type === 'identifier' || (expr.type === 'identifier' && (!namesValue(expr.text) || (besideItself(node, expr.text, parentOf()) && mayBeOfItsType(expr.text, expr.startIndex))) && !isTypeParameterInScope(expr.text, scopeOf(expr)))) && !insideNameof(node)) {
                const rooted = rootedName !== null;
                const chain = [(rootedName ?? expr).text];
                let cur = node;
                // Walk outward while this access is itself the receiver of a further access (a member
                // access only ever nests through its `expression`, and the walk carries the accesses it
                // nests in as `scope.access`): every name but the outermost accessed member is a receiver
                // segment. A generic segment (`A.B<int>.C`) ends the dotted chain.
                for (let outer = scopeOf(node).access; outer !== null; outer = outer.outer) {
                    const nm = cur.childForFieldName('name');
                    if (nm.type !== 'identifier')
                        break;
                    chain.push(nm.text);
                    cur = outer.node;
                }
                if (!namesOwnProgram(chain[0]))
                    refs.push({
                        kind: 'receiver',
                        chain,
                        line: lineOf(expr),
                        enclosingNs: nsChain(node),
                        at: node.startIndex,
                        rooted,
                        ...(rooted ? {} : { ...enclosingTypes(node), ...membersAround(node) }),
                    });
            }
            // A generic member `sp.GetRequiredService<Ctx>()`, `Substitute.For<Ctx>()`: its type arguments are type references; the member name itself is a method, never a type.
            const member = node.childForFieldName('name');
            if (member.type === 'generic_name')
                emitTypeArguments(member);
            return undefined;
        }
        // Extension-method call on an instance-like receiver (m27): `builder.Services.AddInfrastructure()`.
        if (type === 'invocation_expression') {
            // A generic method called by its simple name, `Resolve<Ctx>()`: the type arguments are type references; the method name is not a type.
            const fn = node.childForFieldName('function');
            if (fn.type === 'generic_name')
                emitTypeArguments(fn);
            const call = extensionCall(node);
            if (call !== undefined && !insideNameof(node)) {
                refs.push({
                    kind: 'ext',
                    name: call.name,
                    line: lineOf(node),
                    enclosingNs: nsChain(node),
                    at: node.startIndex,
                    ...extensionReceiver(node, call),
                    ...(call.member === undefined ? {} : { member: call.member }),
                });
            }
            return undefined;
        }
        // Bare type identifiers in base_list entries.
        if (type === 'base_list') {
            for (const c of node.namedChildren)
                emitTypeNode(c);
            return undefined;
        }
        // Bare / generic / qualified type in `new T()`.
        if (type === 'object_creation_expression') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // The element type of `new T[n]` and `stackalloc T[n]` (an array_type, unwrapped through every rank) and the explicitly typed iteration variable of `foreach (T x in …)`. `var` is an implicit_type and names nothing, and so does the implicit `stackalloc[] { … }`; a deconstructing `foreach ((T a, U b) in …)` has no `type` field, its elements are declaration expressions of their own.
        if (type === 'array_creation_expression' || type === 'stackalloc_expression' || type === 'foreach_statement') {
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        // A tuple type with named elements as a type argument, followed by arguments or an initializer (`new List<(Order Item, int Index)>(n)`, `new List<(Order Item, int Index)> { … }`, `Make<(Order Item, int Index)>(n)`): the grammar reads it as `G < (Order Item, int Index) > …`, comparisons around a tuple of declaration expressions. A tuple of declarations is never a valid operand, so after `<` it can only be that tuple type: each named element's type is read (its name never is), and so is a bare unnamed element beside a named one.
        // One generic level deeper or more (`new List<Page<(Order Item, int Index)>>(n)`), the closing `>>` or `>>>` is a shift, which binds tighter than `<`: the grammar reads `(G < Page) < ((Order Item, int Index) >> (n))`, the tuple the shift's left operand. It is the same tuple type, read the same way, and each enclosing generic's name, the right operand of a `<` further left (one per `>` beyond the first), is a type reference too.
        if (type === 'binary_expression' && node.childForFieldName('operator').type === '<') {
            const right = node.childForFieldName('right');
            const shift = right.type === 'binary_expression' && /^>>>?$/.test(right.childForFieldName('operator').type) ? right : undefined;
            const tuple = shift?.childForFieldName('left') ?? right;
            const elements = tuple.type === 'tuple_expression' ? tuple.namedChildren.map((arg) => arg.namedChild(0)) : [];
            if (elements.some((e) => e.type === 'declaration_expression')) {
                for (const e of elements) {
                    if (e.type === 'declaration_expression')
                        emitTypeNode(e.childForFieldName('type'));
                    // An unnamed element beside a named one is a type spelled as the grammar's expression: a bare, generic or `global::` name goes the type way, a dotted one is read as the qualified name it spells (177).
                    else if (e.type === 'identifier' || e.type === 'generic_name' || e.type === 'alias_qualified_name')
                        emitTypeNode(e);
                    else if (e.type === 'member_access_expression')
                        emitMemberAccessType(e);
                }
                // Each generic around the tuple holds it, or the generic that holds it, as its one type argument, so its key has the arity 1 (`List<(Order Item, int Index)>` is ``List`1``).
                const emitHolder = (name) => {
                    if (emitted.has(name.id))
                        return;
                    emitted.add(name.id);
                    if (!isTypeParameterInScope(name.text, scopeOf(name)))
                        pushRef(`${name.text}\`1`, name, lineOf(name));
                };
                let generic = node.childForFieldName('left');
                for (let level = 1; shift !== undefined && level < shift.childForFieldName('operator').type.length; level++) {
                    if (generic.type !== 'binary_expression' || generic.childForFieldName('operator').type !== '<')
                        break;
                    const name = generic.childForFieldName('right');
                    if (name.type === 'identifier')
                        emitHolder(name);
                    generic = generic.childForFieldName('left');
                }
                // The created generic of `new List<(Order Item, int Index)>(n)`, which the grammar reads as `new List` compared with the tuple: it holds the one tuple type argument.
                if (generic.type === 'object_creation_expression') {
                    const created = generic.childForFieldName('type');
                    if (created.type === 'identifier')
                        emitHolder(created);
                }
            }
            return undefined;
        }
        // A declaration expression `out T x`, or an element of a deconstruction target `(T a, U b) = …`. Anywhere else the node is the grammar's reading of a comparison pair (`F(i < A, j > B)` as a declaration of `i<A, j> B`, `F(x.i < A, j > B)` as one of `x.i<A, j> B`), which names no type: nothing under it is read, or the general qualified-name reading below would still take `x.i` and its "type arguments" for types.
        if (type === 'declaration_expression') {
            if (!declaresVariable(scopeOf(node), parentOf)) {
                // The comparison reading (177): `F(x < Limits.Max, y > z)` is two comparisons, so each type argument that is a member access `Limits.Max` is a receiver of its own, `Limits` being a type unless this file declares it as a value.
                const written = node.childForFieldName('type');
                const args = written?.type === 'generic_name' ? findChild(written, 'type_argument_list') : null;
                for (const arg of (args?.namedChildren ?? [])) {
                    const qualifier = arg.type === 'qualified_name' ? arg.childForFieldName('qualifier') : null;
                    const chainText = qualifier !== null ? dottedName(qualifier) : undefined;
                    if (chainText === undefined)
                        continue;
                    const head = chainText.split('.')[0];
                    if (declaredNames.has(head) || isTypeParameterInScope(head, scopeOf(qualifier)))
                        continue;
                    refs.push({
                        kind: 'receiver',
                        chain: chainText.split('.'),
                        line: lineOf(arg),
                        enclosingNs: nsChain(arg),
                        at: arg.startIndex,
                        rooted: false,
                        ...enclosingTypes(arg),
                        ...membersAround(arg),
                    });
                }
                return false;
            }
            emitTypeNode(node.childForFieldName('type'));
            return undefined;
        }
        return undefined;
    });
    return { fileNs, scope, refs, fileLocalTypes, ...(lists.length > 0 ? { lists } : {}), ...(receiverTypes.length > 0 ? { receiverTypes } : {}) };
}
/**
 * Assemble the final `DetectedDep[]` from a pure C# extract plus the LIVE project-global scope.
 *
 * This is the live half (design §14 Correction A): it merges the file-local alias map with
 * `options.projectGlobalUsingAliases` (file-local wins, identical to the original `uses`), builds
 * the `usingPrefixes` union (file prefixes ∪ file global-prefixes ∪ `options.projectGlobalUsings`),
 * then replays the extract's descriptors IN ORDER through the `pushRef` / `S::Tail` rewrite /
 * `pushAttribute` candidate-assembly logic — preserving the original emit order (the per-reference
 * group order is load-bearing; it drives the violation-reason order downstream).
 */
export function assembleCsharpCandidates(extract, options = {}) {
    const out = [];
    const { scope, refs } = extract;
    /** True when the reading `key` names a type this file keeps to itself, or a member of one (C#11 file-local types). Such a type is found at its lookup level, where it removes the public types of that level, so a candidate group ends there. A dotted key is read with each dot after a type boundary as the `+` of a nested type. */
    const fileLocal = new Set(extract.fileLocalTypes);
    // No reading of more names spells one, so a name of thousands of parts asks for its first few alone.
    let longestFileLocal = 0;
    for (const type of fileLocal)
        longestFileLocal = Math.max(longestFileLocal, type.split(/[.+]/).length);
    const isFileLocalReading = (key) => {
        const segments = key.split('.');
        for (let end = 1; end <= Math.min(segments.length, longestFileLocal); end++) {
            for (let dots = 1; dots <= end; dots++) {
                const head = segments.slice(0, dots).join('.');
                const rest = segments.slice(dots, end);
                if (fileLocal.has(rest.length === 0 ? head : `${head}+${rest.join('+')}`))
                    return true;
            }
        }
        return false;
    };
    /** The key of the type this file keeps to itself that the whole reading `key` spells (each dot after a type boundary read as the `+` of a nested type), or undefined. */
    const fileLocalKeyOf = (key) => {
        const segments = key.split('.');
        if (segments.length > longestFileLocal)
            return undefined;
        for (let dots = 1; dots <= segments.length; dots++) {
            const head = segments.slice(0, dots).join('.');
            const rest = segments.slice(dots);
            const type = rest.length === 0 ? head : `${head}+${rest.join('+')}`;
            if (fileLocal.has(type))
                return type;
        }
        return undefined;
    };
    /** The longest type this file keeps to itself that the first names of the reading `key` spell, with the names after it (none when the reading names the type itself), or undefined when the reading leads through no such type. Names after it are members the type inherits, if anything: a nested type of a base class. */
    const throughFileLocal = (key) => {
        const segments = key.split('.');
        for (let end = Math.min(segments.length, longestFileLocal); end >= 1; end--) {
            const type = fileLocalKeyOf(segments.slice(0, end).join('.'));
            if (type !== undefined)
                return { type, rest: segments.slice(end) };
        }
        return undefined;
    };
    /** A type around a reference as its readings name it: a type the file keeps to itself says so (`fileTypeRef`). */
    const typeRef = (typeKey) => (fileLocal.has(typeKey) ? fileTypeRef(typeKey) : typeKey);
    // Project-wide `global using` aliases (A12): a `global using Alias = N.Type;` declared in ANY
    // file is usable in EVERY file. Merge the aggregated set BELOW this file's own aliases — a
    // file-local alias of the same name takes precedence (the local directive wins for this file).
    // Copy first so the cached extract's `scope.aliases` is never mutated (it may be reused across
    // option variants / runs).
    //
    // M7: when the project-wide set maps one alias name to 2+ DISTINCT targets (two files of what
    // the pass could only treat as one project each declare `global using Money = …;` with a
    // different right-hand side), no single target is the binding — picking one would be an
    // order-dependent wrong edge. Such a name (unless this file declares its own alias of that name)
    // is AMBIGUOUS: every reference led by it stays silent.
    const aliases = new Map(scope.aliases);
    const projectAliasTargets = new Map();
    for (const [name, fqn] of options.projectGlobalUsingAliases ?? []) {
        let targets = projectAliasTargets.get(name);
        if (!targets) {
            targets = new Set();
            projectAliasTargets.set(name, targets);
        }
        targets.add(fqn);
    }
    const projectAliases = new Map();
    const ambiguousAliases = new Set();
    for (const [name, targets] of projectAliasTargets) {
        if (targets.size === 1)
            projectAliases.set(name, [...targets][0]);
        if (aliases.has(name))
            continue;
        if (targets.size === 1)
            aliases.set(name, [...targets][0]);
        else
            ambiguousAliases.add(name);
    }
    // The using-import binding level of the compilation unit (R2/R9: an UNORDERED set at one scope): the plain usings outside every namespace body + this file's own `global using` + the project-wide aggregated global usings, all at one tier, read after every enclosing namespace. Sorted by code point so the candidate display order is deterministic and never load-bearing; the CS0104 set rule (≥2 distinct files → silence) is order-independent. A plain using inside a namespace body belongs to that body's level instead (`levelsAt`).
    const usingPrefixes = [
        ...new Set([
            ...scope.prefixDecls.filter((d) => d.body.length === 0).map((d) => d.ns),
            ...scope.globalPrefixes,
            ...(options.projectGlobalUsings ?? []),
        ]),
    ].sort();
    // The types the using static directives of the compilation unit name: this file's own, its global ones and the project's. They import nested types and extension methods at the same level as the usings above.
    const compilationUnitStatics = [
        ...new Set([
            ...scope.staticDecls.filter((d) => d.body.length === 0).map((d) => d.fqn),
            ...scope.globalStatics,
            ...(options.projectGlobalStatics ?? []),
        ]),
    ].sort();
    // The plain usings, using statics and aliases that sit in a namespace body, the only ones whose reach depends on where a reference stands.
    const blockPrefixes = scope.prefixDecls.filter((d) => d.body.length > 0);
    const blockStatics = scope.staticDecls.filter((d) => d.body.length > 0);
    const blockAliases = [...scope.aliasDecls].flatMap(([name, decls]) => decls.filter((d) => d.body.length > 0).map((d) => ({ name, d })));
    /** The using directives of the namespace declarations around a reference at `at` whose enclosing namespaces are `enclosingNs`, innermost first, those without any left out: each plain using, each using static and each alias whose block holds `at`, at the namespace of the body that holds it. A using directive reaches the references of its own body, nested bodies included, and of no other (C# spec §14.5.1). */
    const levelsAt = (enclosingNs, at) => {
        const byNs = new Map();
        const level = (ns) => {
            let l = byNs.get(ns);
            if (l === undefined) {
                l = { ns, prefixes: [], aliases: [], statics: [] };
                byNs.set(ns, l);
            }
            return l;
        };
        for (const d of blockPrefixes)
            if (at >= d.start && at < d.end)
                level(d.body[0]).prefixes.push(d.rooted ? `global::${d.ns}` : d.ns);
        for (const { name, d } of blockAliases)
            if (at >= d.start && at < d.end)
                level(d.body[0]).aliases.push(name);
        for (const d of blockStatics)
            if (at >= d.start && at < d.end)
                level(d.body[0]).statics.push(d.rooted ? `global::${d.fqn}` : d.fqn);
        return enclosingNs.filter((ns) => byNs.has(ns)).map((ns) => byNs.get(ns));
    };
    /** The directive of the alias `name` declared in a body of namespace `ns` whose block holds `at`. */
    const aliasAt = (name, ns, at) => (scope.aliasDecls.get(name) ?? []).find((d) => d.body[0] === ns && at >= d.start && at < d.end);
    /**
     * The namespaces a namespace name written in a using directive may stand for (`name`, read in a body whose enclosing namespaces are `chain`, innermost first, with the using directives of the declarations around that body in `levels`), in C# lookup order (spec §14.5.3, §7.8.1): at each namespace of the chain, nearest first, its member namespace of that name; where a declaration of that namespace holds an alias of the name's first segment, that alias decides, read where its own directive reads its target; the global namespace last. A name written after `global::` is read from the global namespace only. Each reading but the first carries the nearer names of the first segment the lookup would stop at (`shadow`), so a nearer namespace the repository declares voids it.
     */
    const namespaceReadings = (chain, levels, at, name) => {
        // A namespace written after `global::` is read from the global namespace only, whatever is nearer (C# spec §14.8.1).
        if (name.startsWith('global::'))
            return [{ key: name.slice('global::'.length), shadow: [] }];
        const lead = name.split('.')[0];
        const out = [];
        const shadow = [];
        for (const ns of chain) {
            out.push({ key: `${ns}.${name}`, shadow: [...shadow] });
            shadow.push(`${ns}.${lead}`);
            if (!levels.some((o) => o.ns === ns && o.aliases.includes(lead)))
                continue;
            const d = aliasAt(lead, ns, at);
            if (d !== undefined) {
                const target = `${d.fqn}${name.slice(lead.length)}`;
                const read = d.rooted ? [{ key: target, shadow: [] }] : namespaceReadings(d.body, d.outer, d.start, target);
                for (const r of read)
                    out.push({ key: r.key, shadow: [...shadow, ...r.shadow] });
            }
            return out;
        }
        out.push({ key: name, shadow });
        return out;
    };
    /** One CS0104 set: the readings `key(namespace)` of each namespace the plain usings of `levels[k]` import (each read where that declaration stands: `chain` starts at its namespace, and the declarations farther out take part), behind the nearer names `base`. `nestedOnly` is carried on each member when given (R4). When `imported` is given, the set also holds the readings `imported.key(type)` of each type the `using static` directives of `levels[k]` name (a nested type, or an extension method, of the type; C# spec §14.5.4), the type read where its directive stands without the `using static` directives farther out (a limit: a type only an outer `using static` reaches is not seen there, which keeps a deep nest of them from multiplying the readings). */
    const levelSet = (chain, levels, k, at, key, nestedOnly, base, imported) => {
        const set = [];
        for (const p of levels[k].prefixes) {
            for (const r of namespaceReadings(chain, levels.slice(k + 1), at, p)) {
                const shadow = [...base, ...r.shadow];
                set.push({ symbolKey: key(r.key), ...(nestedOnly === undefined ? {} : { nestedOnly }), ...(shadow.length > 0 ? { shadow } : {}) });
            }
        }
        if (imported === undefined)
            return set;
        const plain = levels.slice(k + 1).map((o) => (o.statics.length === 0 ? o : { ...o, statics: [] }));
        for (const s of levels[k].statics) {
            const rooted = s.startsWith('global::');
            for (const h of typeReadings(rooted ? [] : chain, rooted ? [] : plain, at, rooted ? s.slice('global::'.length) : s)) {
                for (const m of h.set ?? [h]) {
                    set.push({ symbolKey: imported.key(m.symbolKey), ...(imported.nestedOnly ? { nestedOnly: true } : {}), shadow: [...base, ...(m.shadow ?? [])] });
                }
            }
        }
        return set;
    };
    /** `hints` read behind the nearer names `shadow`: each hint, and each member of its set, gains them. */
    const behind = (hints, shadow) => {
        const sets = new Map();
        const moved = (set) => {
            let m = sets.get(set);
            if (m === undefined) {
                m = set.map((s) => ({ ...s, shadow: [...shadow, ...(s.shadow ?? [])] }));
                sets.set(set, m);
            }
            return m;
        };
        return hints.map((h) => (h.set === undefined ? { ...h, shadow: [...shadow, ...(h.shadow ?? [])] } : { ...h, set: moved(h.set) }));
    };
    /** The alias `name` as a reference inside `enclosingNs` sees it, or undefined when no alias of that name is in scope there. An alias is in scope only inside the namespace body that holds its directive (the compilation unit holds every body), and where several directives of one name reach the use the nearest body wins; `bodyNs` the namespace of the body itself (undefined for the compilation unit). A project-wide `global using` alias sits in the compilation unit and reads its target from the root. */
    const viewAlias = (name, enclosingNs, at) => {
        // A name this file declares as an alias is read from its own directives: the one whose block is the innermost around the use. A block-only alias does not hide a project-wide `global using` alias of the same name, which sits in the compilation unit.
        let best;
        let bestStart = -1;
        for (const d of scope.aliasDecls.get(name) ?? []) {
            if (at < d.start || at >= d.end || d.start < bestStart)
                continue;
            const bodyNs = d.body[0];
            const index = bodyNs === undefined ? enclosingNs.length : enclosingNs.indexOf(bodyNs);
            if (index < 0)
                continue;
            best = { target: d.fqn, chain: d.rooted ? [] : d.body, outer: d.rooted ? [] : d.outer, bodyNs, at: d.start };
            bestStart = d.start;
        }
        if (best !== undefined)
            return best;
        const projectTarget = projectAliases.get(name);
        return projectTarget === undefined ? undefined : { target: projectTarget, chain: [], outer: [], bodyNs: undefined, at: 0 };
    };
    /**
     * The readings of a type name written in a using directive's target (`name`, read in the body whose enclosing namespaces are `chain`, innermost first, with the using directives of the declarations around that body in `outer` and `at` a position inside that body), in C# lookup order (spec §7.8.1, §14.5.2): at each namespace of the chain, nearest first, the member of that namespace; then, where a declaration of that namespace holds using directives, an alias of the name's first segment decides there, read where its own directive reads its target; or else the types of the namespaces its plain usings import (each namespace read where that declaration stands, `namespaceReadings`) and the nested types of the types its `using static` directives name form one CS0104 set (a dotted name binds only a nested type under them, R4); and the global namespace last. Every reading but the first carries the nearer namespaces or types of the first segment the lookup would stop at (`shadow`). The using directives of the body that holds the directive take no part, and neither do those of the compilation unit (a silence: C# reads them only after the global namespace).
     */
    const typeReadings = (chain, outer, at, name) => {
        const lead = name.split('.')[0];
        const nested = name.includes('.');
        const hints = [];
        const seen = new Set();
        const add = (hint) => {
            if (seen.has(hint.symbolKey))
                return;
            seen.add(hint.symbolKey);
            hints.push(hint);
        };
        const shadow = [];
        const reading = (symbolKey) => (shadow.length > 0 ? { kind: 'symbol', symbolKey, shadow: [...shadow] } : { kind: 'symbol', symbolKey });
        for (const [i, ns] of chain.entries()) {
            add(reading(`${ns}.${name}`));
            shadow.push(`${ns}.${lead}`);
            const k = outer.findIndex((o) => o.ns === ns);
            if (k < 0)
                continue;
            if (outer[k].aliases.includes(lead)) {
                const d = aliasAt(lead, ns, at);
                if (d !== undefined) {
                    const target = `${d.fqn}${name.slice(lead.length)}`;
                    const read = d.rooted ? [{ kind: 'symbol', symbolKey: target }] : typeReadings(d.body, d.outer, d.start, target);
                    for (const h of behind(read, shadow))
                        add(h);
                }
                return hints;
            }
            const from = chain.slice(i);
            // A `using static T;` imports the nested types of T: the member `T.<name>` read as a nested type only, wherever T is read.
            const set = levelSet(from, outer, k, at, (p) => `${p}.${name}`, nested, shadow, { key: (t) => `${t}.${name}`, nestedOnly: true });
            for (const m of set)
                add({ kind: 'symbol', symbolKey: m.symbolKey, nestedOnly: m.nestedOnly, set });
        }
        add(reading(name));
        return hints;
    };
    /** The readings of an alias target (plus a dotted `tail`): where its directive reads it (`typeReadings`). */
    const aliasTargetHints = (view, tail) => typeReadings(view.chain, view.outer, view.at, `${view.target}${tail}`);
    /** The readings up to the first that names a file-local type of this file, or a set one member of which does: a name found there ends the lookup (see `isFileLocalReading`). */
    const beforeFileLocal = (hints) => {
        const end = hints.findIndex((h) => h.kind === 'symbol' && (isFileLocalReading(h.symbolKey) || (h.set ?? []).some((m) => isFileLocalReading(m.symbolKey))));
        return end < 0 ? hints : hints.slice(0, end);
    };
    /** Push ONE group of readings in order (an alias rewrite, `S::Tail`): the first that binds wins. */
    const pushHints = (candidates, line) => {
        const kept = beforeFileLocal(candidates);
        if (kept.length > 0)
            out.push({ candidates: kept, kind: 'import', line });
    };
    /**
     * Build and push ONE ordered candidate group for a reference whose written text is `ref` (a
     * dotted partial name or a bare identifier) with its precomputed `enclosingNs` chain. Candidate
     * order = C# name-binding order:
     *   [nested types of the enclosing types, innermost first] ++ [alias-expansion?] ++ [enclosing-ns chain innermost→outermost]
     *                       ++ [verbatim / bare top-level] ++ [compilation-unit using-prefix block, sorted]
     * with resolution refinements attached as hint metadata (invisible to the group's display
     * shape, which reads only `symbolKey`):
     *   - the alias candidate carries a CO-DEFINITION set (R8): the alias target plus the same
     *     simple name's enclosing-ns + verbatim readings — if the alias AND a same-named member
     *     both resolve (2+ distinct files), the simple name is ambiguous → silence.
     *   - the using-prefix candidates form ONE CS0104 set (R9): classification resolves the union
     *     of all using-prefix expansions; 2+ distinct files → ambiguous → silence.
     *   - a using-prefix candidate on a MULTI-segment ref is `nestedOnly` (R4): `using A;` + `B.T`
     *     may bind `A.B+T` (B a type, T nested) but NEVER the dotted `A.B.T` (B a sub-namespace).
     */
    const pushRef = (ref, enclosingNs, line, rooted, at, types = [], unless, steps, ends) => {
        // A `global::`-rooted reference (R12) is resolved as a fully-qualified name FROM THE ROOT —
        // no alias, no enclosing-namespace, no using-prefix expansion; the verbatim is the sole
        // candidate.
        if (rooted) {
            if (isFileLocalReading(ref))
                return true;
            const candidates = [{ kind: 'symbol', symbolKey: ref }];
            // `global::Program` names the global `Program`, which may be the implicit class of a file of top-level statements (the fallback after an explicit one).
            if (ref === 'Program')
                candidates.push({ kind: 'symbol', symbolKey: IMPLICIT_PROGRAM_KEY });
            out.push({ candidates, kind: 'import', line });
            steps?.push(...candidates.map(() => 0));
            return false;
        }
        // The nested types of each enclosing type, innermost type first, from every part of a partial type: C# reads them before any namespace, alias or using (spec §7.6.1, §12.8.4). A dotted `X.Y` reads `<Outer>+X.Y`, which the resolver's guarded split binds as `<Outer>+X+Y`.
        const nestedReadings = types.map((t) => ({ kind: 'symbol', symbolKey: `${t}+${ref}`, within: typeRef(t), ...(unless === undefined ? {} : { unless }) }));
        // A nested type of a file-local type is found there, before any namespace: the group ends at it.
        const localNested = nestedReadings.findIndex((h) => isFileLocalReading(h.symbolKey));
        if (localNested >= 0) {
            if (ends !== undefined)
                ends.type = fileLocalKeyOf(nestedReadings[localNested].symbolKey);
            nestedReadings.length = localNested;
        }
        const lead = ref.split('.')[0];
        if (ambiguousAliases.has(lead)) {
            // M7: an alias with 2+ project-wide targets → silence, unless a nested type of an enclosing type, which comes before every alias, binds.
            if (nestedReadings.length > 0)
                out.push({ candidates: nestedReadings, kind: 'import', line });
            steps?.push(...nestedReadings.keys());
            return localNested >= 0;
        }
        const multi = ref.includes('.');
        const aliasView = viewAlias(lead, enclosingNs, at);
        const candidates = [...nestedReadings];
        // The step of the lookup each candidate is read at (`steps`, when asked for): one per enclosing type, then for each enclosing namespace its own members and then what its using directives import, then the compilation unit's alias, the global namespace, the compilation unit's usings and the implicit `Program`. The steps depend on where the reference stands and on its first name alone, so the readings of `A` and of `A.B` at one place can be laid side by side (a receiver, read one prefix at a time). No reading stands behind a nearer namespace of the first name (`shadow`): whether the calling project sees that namespace is not known here, so a prefix that binds nothing at a step lets the next step be read.
        let step = nestedReadings.length;
        steps?.push(...nestedReadings.keys());
        const pushed = new Set();
        // Set once a reading names a file-local type: nothing farther is a candidate.
        let ended = localNested >= 0;
        const add = (hint) => {
            if (ended)
                return;
            if (hint.kind === 'symbol') {
                const through = throughFileLocal(hint.symbolKey);
                if (through !== undefined) {
                    // The lookup ends at the type the file keeps to itself. Where the reading names that type, the caller may ask which it is (`ends`); where it leads through the type to a name the type does not declare, that name is read in the type, which finds what its base classes hand down (`Worker.Options` through `file class Worker : WorkerBase`).
                    if (through.rest.length === 0) {
                        if (ends !== undefined)
                            ends.type = through.type;
                    }
                    else {
                        candidates.push({ kind: 'symbol', symbolKey: `${through.type}+${through.rest.join('.')}`, within: fileTypeRef(through.type) });
                        steps?.push(step);
                    }
                    ended = true;
                    return;
                }
                if (pushed.has(hint.symbolKey))
                    return;
                pushed.add(hint.symbolKey);
            }
            candidates.push(hint);
            steps?.push(step);
        };
        const addSet = (set) => {
            if (set.some((m) => isFileLocalReading(m.symbolKey)))
                ended = true;
            for (const m of set)
                add({ kind: 'symbol', symbolKey: m.symbolKey, nestedOnly: m.nestedOnly, set });
        };
        const pushAlias = (view) => {
            // The alias rewrites the leftmost segment; the dotted tail follows it. Its target is read where the directive reads it, nearest namespace of the body first (C# spec §14.5.2).
            const tail = ref.slice(lead.length); // leading '.', or '' for a bare ref
            // Co-definition set (R8): a member named like the alias in the SAME body (CS0576) competes with
            // it — 2+ of these resolving = ambiguous → silence. A member of an outer namespace loses to the alias.
            const sameBody = view.bodyNs === undefined ? ref : `${view.bodyNs}.${ref}`;
            for (const hint of aliasTargetHints(view, tail)) {
                // A reading through an outer using is already a CS0104 set; the same-body member joins it.
                const own = hint.set ?? [{ symbolKey: hint.symbolKey, ...(hint.shadow === undefined ? {} : { shadow: hint.shadow }) }];
                const coDef = own.some((m) => m.symbolKey === sameBody) ? own : [...own, { symbolKey: sameBody }];
                add({ ...hint, set: coDef });
            }
        };
        // Each enclosing namespace, innermost first: an alias of its body (whose own member competes with it, R8), its member, then the types the plain usings of its declarations import (one CS0104 set; a multi-segment ref is nested-split-only under them, R4), before the next namespace outward (C# spec §7.8.1). A member of a namespace nearer than the alias's body hides the alias.
        const levels = levelsAt(enclosingNs, at);
        for (const [i, ns] of enclosingNs.entries()) {
            if (aliasView !== undefined && aliasView.bodyNs === ns)
                pushAlias(aliasView);
            add({ kind: 'symbol', symbolKey: `${ns}.${ref}` });
            step++;
            const k = levels.findIndex((o) => o.ns === ns);
            if (k >= 0)
                addSet(levelSet(enclosingNs.slice(i), levels, k, at, (p) => `${p}.${ref}`, multi, [], { key: (t) => `${t}.${ref}`, nestedOnly: true }));
            step++;
        }
        // An alias of the compilation unit, or a project-wide `global using` alias, comes after every enclosing namespace.
        if (aliasView !== undefined && aliasView.bodyNs === undefined)
            pushAlias(aliasView);
        step++;
        // The global namespace's own member (the verbatim reading), before the using directives of the compilation unit, which is the declaration of the global namespace (C# spec §7.8.1): `using Lib;` beside a global `Order` leaves `Order` the global type.
        add({ kind: 'symbol', symbolKey: ref });
        step++;
        // The using-prefix expansions of the compilation unit and the project (one CS0104 set), the last of the explicit readings, with the nested types the using static directives of the compilation unit and the project import (a type read from the global namespace).
        addSet([...usingPrefixes.map((p) => ({ symbolKey: `${p}.${ref}`, nestedOnly: multi })), ...compilationUnitStatics.map((t) => ({ symbolKey: `${t}.${ref}`, nestedOnly: true }))]);
        // A bare `Program` may name the implicit class of a file of top-level statements, but only when no explicit reading binds: its fallback key comes after all of them.
        step++;
        if (ref === 'Program')
            add({ kind: 'symbol', symbolKey: IMPLICIT_PROGRAM_KEY });
        // Where the name stands as a value's would (the receiver of a member access), every reading holds only while the name is no member of a type around it (`unless`).
        if (unless !== undefined)
            for (const c of candidates)
                c.unless = unless;
        if (candidates.length > 0)
            out.push({ candidates, kind: 'import', line });
        return ended;
    };
    /** Emit a two-reading attribute group (`written` and its `Attribute`-suffixed form) as ONE
     *  ordered group, each reading carrying its own alias/enclosing-ns/using/verbatim candidates,
     *  concatenated so the verbatim short form is reached only when nothing nearer binds. */
    const pushAttribute = (written, suffixed, enclosingNs, line, rooted, at, types = []) => {
        const before = out.length;
        const writtenLocal = pushRef(written, enclosingNs, line, rooted, at, types);
        const writtenGroup = out.splice(before)[0]?.candidates ?? [];
        const suffixedLocal = suffixed !== undefined && pushRef(suffixed, enclosingNs, line, rooted, at, types);
        const suffixedGroup = suffixed === undefined ? undefined : (out.splice(before)[0]?.candidates ?? []);
        pushReadings(written, writtenGroup, suffixedGroup, writtenLocal || suffixedLocal, line);
    };
    /**
     * Push the one reference an attribute is, from the group of each of its readings. C# resolves the written name and the suffixed name each by itself and takes the one that is an attribute class (spec §23.3), so the two groups travel apart in one candidate (`attribute`) and the resolver chooses. Where a reading ends at a type this file keeps to itself (`local`), which no key names, the readings stay one ordered group as before: the first that binds wins.
     */
    const pushReadings = (written, writtenGroup, suffixedGroup, local, line) => {
        if (local) {
            const before = out.length;
            for (const candidates of [writtenGroup, suffixedGroup ?? []])
                if (candidates.length > 0)
                    out.push({ candidates, kind: 'import', line });
            mergeGroupsFrom(before, line);
            return;
        }
        if (writtenGroup.length === 0 && (suffixedGroup ?? []).length === 0)
            return;
        out.push({ candidates: [{ kind: 'symbol', symbolKey: written, attribute: { written: writtenGroup, ...(suffixedGroup === undefined ? {} : { suffixed: suffixedGroup }) } }], kind: 'import', line });
    };
    /** Merge every group pushed since `before` into ONE ordered group (first-seen key order), so
     *  several readings of one reference resolve as a single dependency: the first reading that
     *  binds wins, and a present-but-ambiguous reading silences the rest. */
    const mergeGroupsFrom = (before, line) => {
        if (out.length <= before + 1)
            return;
        const merged = [];
        const seenK = new Set();
        for (const g of out.splice(before)) {
            for (const c of g.candidates) {
                if (c.kind === 'symbol') {
                    if (seenK.has(c.symbolKey))
                        continue;
                    seenK.add(c.symbolKey);
                }
                merged.push(c);
            }
        }
        out.push({ candidates: merged, kind: 'import', line });
    };
    /** The extension-method group for a call `value.Name(…)` at `at`: the extension keys of the enclosing
     *  namespaces innermost first, each followed by the namespaces the plain usings of its declarations
     *  import (one set), then the global namespace, then the namespaces of the compilation unit's and the project's usings as ONE set (2+ owners declaring an
     *  in-scope `Name` → ambiguous → silence). Aliases import no
     *  extension methods. A `using static T;` imports those of the class T, read as the key `T#Name()` the class declares beside the namespace's key, at the level of its directive. */
    const pushExtension = (name, enclosingNs, line, at, unless, takes) => {
        const candidates = [];
        const pushed = new Set();
        const addSet = (set) => {
            for (const m of set) {
                if (pushed.has(m.symbolKey))
                    continue;
                pushed.add(m.symbolKey);
                candidates.push({ kind: 'symbol', symbolKey: m.symbolKey, set });
            }
        };
        const levels = levelsAt(enclosingNs, at);
        for (const [i, ns] of enclosingNs.entries()) {
            pushed.add(extensionKey(ns, name));
            candidates.push({ kind: 'symbol', symbolKey: extensionKey(ns, name) });
            const k = levels.findIndex((o) => o.ns === ns);
            if (k >= 0)
                addSet(levelSet(enclosingNs.slice(i), levels, k, at, (p) => extensionKey(p, name), undefined, [], { key: (t) => classExtensionKey(t, name), nestedOnly: false }));
        }
        // The compilation unit is the last level, and its namespace is the global one: the global namespace's own static classes come before the namespaces its using directives import (C# spec §12.8.10.3, §7.8.1).
        pushed.add(extensionKey('', name));
        candidates.push({ kind: 'symbol', symbolKey: extensionKey('', name) });
        // A namespace both enclosing and imported only repeats a key already read.
        addSet([...usingPrefixes.filter((p) => !enclosingNs.includes(p)).map((p) => ({ symbolKey: extensionKey(p, name) })), ...compilationUnitStatics.map((t) => ({ symbolKey: classExtensionKey(t, name) }))]);
        // Every extension reading carries the counts of the call, which say which extension methods of its key can take it (`takes`), and the conditions under which the call is no extension call at all (`unless`).
        for (const c of candidates)
            c.takes = takes;
        if (unless.length > 0)
            for (const c of candidates)
                c.unless = unless;
        out.push({ candidates, kind: 'import', line });
    };
    // The two parts the descriptors name by place. An extract a store kept without them (it copied `refs` and the fields it knew) names places that hold nothing: a descriptor that does gives no group, since the condition it carries cannot be read and the edge without it may be the false one.
    const lists = (extract.lists ?? []).map((list) => list.map(typeRef));
    /** The readings of the receiver type at `place` of the extract's `receiverTypes`, built once for every call that names it, and, where they end at a type the file keeps to itself, that type (the receiver's type when no nearer reading binds); undefined where the extract holds nothing at that place. */
    const receiverGroups = new Map();
    const receiverType = (place) => {
        let group = receiverGroups.get(place);
        if (group === undefined) {
            const written = extract.receiverTypes?.[place];
            if (written === undefined)
                return undefined;
            if (written.kind === 'plain') {
                const ends = {};
                const before = out.length;
                pushRef(written.ref, written.enclosingNs, written.line, written.rooted, written.at, written.types, undefined, undefined, ends);
                group = { readings: out.splice(before)[0]?.candidates ?? [], ...(ends.type === undefined ? {} : { fileType: fileTypeRef(ends.type) }) };
            }
            else
                group = { readings: groupOf(written) };
            receiverGroups.set(place, group);
        }
        return group;
    };
    const receiverReadings = (place) => receiverType(place)?.readings;
    /** The ordered group of readings one reference gives, taken aside instead of pushed (empty when it gives none). */
    const groupOf = (r) => {
        const before = out.length;
        replay(r);
        return out.splice(before)[0]?.candidates ?? [];
    };
    // Replay the descriptors in original emit order (static targets first, then alias-RHS embedded
    // types, then the main walk) — the order is load-bearing for the downstream reason order.
    const replay = (r) => {
        switch (r.kind) {
            case 'target': {
                // A named type of a using alias or `using static` target, read where the directive reads it (`typeReadings`). A bare `Program` may be the implicit class of top-level statements, as in `pushRef`.
                const candidates = typeReadings(r.enclosingNs, r.outer ?? [], r.at, r.fqn);
                if (r.fqn === 'Program')
                    candidates.push({ kind: 'symbol', symbolKey: IMPLICIT_PROGRAM_KEY });
                pushHints(candidates, r.line);
                break;
            }
            case 'plain': {
                const members = r.members === undefined ? undefined : lists[r.members];
                if (r.members !== undefined && members === undefined)
                    break;
                pushRef(r.ref, r.enclosingNs, r.line, r.rooted, r.at, r.types, members === undefined ? undefined : [{ kind: 'member', types: members, name: r.ref }]);
                break;
            }
            case 'alias': {
                // `S::Tail` (B5): rewrite the leftmost alias to its aliased FQN and resolve `N.Tail` from
                // the root (verbatim FQN). Fires ONLY when `S` is a confirmed alias in the MERGED map —
                // an extern/unknown alias (`Lib::A.B`) is dropped (its `::` text cannot collide with a
                // dot-only key → R13 silence-by-luck).
                const view = viewAlias(r.aliasName, r.enclosingNs, r.at);
                if (view !== undefined)
                    pushHints(aliasTargetHints(view, `.${r.tail}`), r.line);
                break;
            }
            case 'attr': {
                if (r.alias === undefined) {
                    pushAttribute(r.written, r.suffixed, r.enclosingNs, r.line, r.rooted === true, r.at, r.types);
                    break;
                }
                // `[S::Foo]`: both readings in the namespace `S` names, from the root (B5); nothing when `S` is no confirmed alias.
                const view = viewAlias(r.alias, r.enclosingNs, r.at);
                if (view !== undefined) {
                    const writtenAll = aliasTargetHints(view, `.${r.written}`);
                    const suffixedAll = r.suffixed === undefined ? undefined : aliasTargetHints(view, `.${r.suffixed}`);
                    const writtenGroup = beforeFileLocal(writtenAll);
                    const suffixedGroup = suffixedAll === undefined ? undefined : beforeFileLocal(suffixedAll);
                    pushReadings(r.written, writtenGroup, suffixedGroup, writtenGroup.length < writtenAll.length || (suffixedGroup?.length ?? 0) < (suffixedAll?.length ?? 0), r.line);
                }
                break;
            }
            case 'receiver': {
                // Each dotted prefix of the receiver is one reading, merged into ONE group in the order of the lookup: C# binds the first name at the nearest step that knows it (a type around the receiver, an enclosing namespace, its usings, and so on outward) and reads the next names in what it found, so at each step the prefixes are read shortest first, before any reading of a step farther out. `Data.Row.Parse()` in `namespace App.Web` reads `App.Data.Row` before a class `Data` of the global namespace. A `global::` receiver reads each prefix from the root only, where no alias applies. A first name that is an ambiguous project-wide alias leaves only the nested types of the enclosing types (`pushRef`).
                const rooted = r.rooted === true;
                const members = r.members === undefined ? undefined : lists[r.members];
                if (r.members !== undefined && members === undefined)
                    break;
                const unless = members === undefined ? undefined : [{ kind: 'member', types: members, name: r.chain[0] }];
                const readings = [];
                for (let i = 1; i <= r.chain.length; i++) {
                    const before = out.length;
                    const steps = [];
                    pushRef(r.chain.slice(0, i).join('.'), r.enclosingNs, r.line, rooted, r.at, r.types, unless, steps);
                    for (const [k, hint] of (out.splice(before)[0]?.candidates ?? []).entries())
                        readings.push({ hint, step: steps[k] });
                }
                const merged = [];
                const seen = new Set();
                // A stable sort: within a step the prefixes keep their order, shortest first.
                for (const { hint } of readings.sort((a, b) => a.step - b.step)) {
                    const key = hint.symbolKey;
                    if (seen.has(key))
                        continue;
                    seen.add(key);
                    merged.push(hint);
                }
                if (merged.length > 0)
                    out.push({ candidates: merged, kind: 'import', line: r.line });
                break;
            }
            case 'ext': {
                // The receiver's written type, where the file gives one, is a condition on every reading of the group: an instance method of that name there takes the call.
                const written = (r.on ?? []).map(receiverType);
                const from = r.from === undefined ? [] : lists[r.from];
                const holders = r.member === undefined ? [] : lists[r.member.types];
                if (from === undefined || holders === undefined || written.includes(undefined))
                    break;
                const known = written;
                const receivers = known.filter((g) => g.fileType === undefined && g.readings.length > 0).map((g) => g.readings);
                // A receiver whose written type is a type the file keeps to itself: that type, unless a nearer reading binds.
                const fileReceivers = known.filter((g) => g.fileType !== undefined).map((g) => ({ readings: g.readings, type: g.fileType }));
                // The written type of each argument, as the conditions read it; an argument whose type the extract does not hold says nothing.
                const argTypes = r.argTypes?.map((a) => {
                    if (a === null || typeof a === 'string')
                        return a;
                    const place = typeof a === 'number' ? a : a[0];
                    const readings = receiverReadings(place);
                    if (readings === undefined || readings.length === 0)
                        return null;
                    if (typeof a === 'number')
                        return { type: readings };
                    const around = a[1] === undefined ? undefined : lists[a[1]];
                    const named = extract.receiverTypes[place];
                    if ((a[1] !== undefined && around === undefined) || named.kind !== 'plain')
                        return null;
                    return { member: readings, ...(around === undefined ? {} : { unless: { types: around, name: named.ref.split('.')[0] } }) };
                });
                const call = { method: r.name, args: r.args ?? 0, typeArgs: r.typeArgs ?? 0, from, ...(argTypes === undefined ? {} : { argTypes }) };
                const unless = [];
                // A receiver the file does not declare is a value only as a member of a type around the call.
                if (r.member !== undefined)
                    unless.push({ kind: 'no-member', types: holders, name: r.member.name, ...(r.member.direct ? { call } : {}), ...(r.member.own === true ? { own: true } : {}) });
                if (receivers.length > 0 || fileReceivers.length > 0 || r.self !== undefined)
                    unless.push({ kind: 'instance-method', ...call, receivers, ...(fileReceivers.length === 0 ? {} : { fileReceivers }), ...(r.self === undefined ? {} : { self: typeRef(r.self) }) });
                // The one written type of the receiver, where there is exactly one and no type of the file stands in for it, tells the extension methods of the name apart by the receiver they take.
                const receiver = written.length === 1 && receivers.length === 1 && fileReceivers.length === 0 && r.self === undefined ? receivers[0] : undefined;
                pushExtension(r.name, r.enclosingNs, r.line, r.at, unless, { args: call.args, typeArgs: call.typeArgs, ...(receiver === undefined ? {} : { receiver }) });
                break;
            }
        }
    };
    for (const r of refs)
        replay(r);
    return out;
}
/** The C# `uses()` — the delegating composition of the pure extract and the live assemble. The
 *  parity invariant `uses(file, opts) === assembleCsharpCandidates(extractCsharpRefs(file), opts)`
 *  holds by construction (this IS that composition). */
function uses(file, options = {}) {
    return assembleCsharpCandidates(extractCsharpRefs(file), options);
}
/** The C# `uses` with the optional cross-file global-using scope — called directly by the
 *  pass-level pre-pass (the consumer's relation pass) to inject project-wide `global using` prefixes. The interface
 *  `uses` (1-arg) on `csharpExtractor` delegates here with no options. */
export function csharpUses(file, options) {
    return uses(file, options);
}
export const csharpExtractor = {
    languages: new Set(['csharp']),
    rev: 50,
    declarations,
    uses,
};
