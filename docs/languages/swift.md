# Swift

Runes reads in Swift files the types, the macros and the modules they name, and gives an edge to the file that declares each. Runes 1.2.0 answered `null` for `.swift` and read nothing from it.

A Swift file names no other file. It names types, and in a working module one file declares each of them. Runes follows those names, in the order the compiler looks them up. Where the source does not say which file a name comes from, Runes gives no edge and says why.

This page says what a consumer does to get the edges, which module a file is in, what counts, which file each name leads to, and where the answer can be wrong or missing.

## What a consumer does

| To get | Do |
|---|---|
| any Swift | ship `swift` with the grammars. **A consumer that names its grammars one by one and parses every file that has an extractor fails on the first Swift file until it does** |
| edges | read what every `.swift` file declares before asking for the uses of one, as for C#, Kotlin and Ruby. A consumer that reads one file alone gets answers about that file alone |
| the same edges on every machine | pass a `FileView` that lists `Package.swift`, every `.swift` file, and the headers and module maps of C targets. A C target without its headers is a module Runes cannot read, and CodexBar loses 44 of its 5,405 pairs of files that way |
| the reason for silence in an Xcode project | show `module-unknown` from `onDiagnostic` |
| to know what a manifest hides | show `config-unreadable` from `onDiagnostic`: a target whose name or path `Package.swift` computes |

A consumer that wraps the function of `makeResolvePathToFile` passes `callForm` and the seventh argument, `within`, on. Without `callForm` every Swift use answers `unfollowed`, and without `within` a name is looked up as if it stood at the top of its file.

`declarations()` gives one key per file, a record of all it states. The records of 3,526 files of firefox-ios take 2.5 MB, those of 8,967 files of apple-browsers 8 MB.

**Cost.** A large project of 9,289 files gave 104,054 edges in 102 seconds with 1.2 GB of memory, on one computer.

## Modules

A name is looked up in the file's own module and in the modules the file imports. The Swift Package Manager decides which file belongs to which module. Runes reads `Package.swift` as text, through the `FileView`, and never runs it.

**A module is the folder of a target, not its name.** Two packages of one repository may hold a module of one name.

### What is read in a manifest

Every call of `.target`, `.executableTarget`, `.testTarget`, `.macro`, `.plugin` and `.systemLibrary` that does not stand in a list named `dependencies:` or `plugins:`, wherever it is: in `targets:`, in `targets +=`, in a branch of `#if`. And every `.package(path:)`.

| Argument | What it does |
|---|---|
| `name:` | the module's name, each character no identifier may hold turned into `_`, a digit at its start too (`App-Core` is imported as `App_Core`, `3D.Kit` as `_D_Kit`) |
| `path:` | the folder, from the manifest's own. `""` and `"."` are the package's root |
| no `path:` | the folder named like the target in the first of `Sources`, `Source`, `src`, `srcs` that exists; for a test, `Tests` comes first; for a plugin, `Plugins` alone. When it has no folder of its name and no other target looks in the same place, the whole of that folder. A target, an executable and a macro look in one place, tests in another, plugins in a third |
| `exclude:` | files and folders taken out |
| `sources:` | when given, the only files and folders whose code counts. The headers of a module of C count without it, as they do for the Package Manager |

In its folder a target takes every `.swift` file, but not one under a name that starts with a dot, in a folder that ends in `.docc`, `.xcassets`, `.xcodeproj`, `.xcworkspace` or `.playground`, under the folder of another target or of another package, or the manifests themselves. When no `.swift` file is left, the module is one of C, and its files are the headers under `include` or under `publicHeadersPath:`. A `.systemLibrary` compiles nothing: its files are the headers in its own folder, beside `module.modulemap`, and not those in `include` or any other folder below. It never takes the whole of `Sources`. A header is a file with one of the nine endings the Package Manager counts as one (`FileRuleDescription.header` in its `TargetSourcesBuilder.swift`): `.h`, `.hh`, `.hpp`, `.h++`, `.hp`, `.hxx`, `.H`, `.ipp`, `.def`.

A file that two targets take has no module. A call with `condition:` or `package:` is a dependency wherever it stands, and one with `targets:` is a product, so neither is a target. A call with a name alone may be a dependency kept in a variable (`let core: Target.Dependency = .target(name: "Core")`), so it counts only when no other call says more of that name.

A target is **unknown** when its name or its path is no plain string, or when the call has a label the Package Manager does not know, which means a helper of the manifest's own. The other targets still count. In an `exclude:` or `sources:` with anything but plain strings in it, the plain strings count. A manifest that cannot be read whole is told to `onDiagnostic` once, as `config-unreadable`, with the line of the first such place, a computed path of a local package among them.

In 22 projects this reads the same 1,209 targets a reader with a tree finds. Four of them have a computed name.

### Which module an import names

1. **A file in a target:** a target of that name in its own package, then one in the packages it reaches through `.package(path:)`, to any depth. Two reached packages with one: `ambiguous`. When the package or one it reaches has a `.package(path:)` whose path is computed, a name that only another package of the repository has is `unfollowed`, because that path may lead there. Anything else comes from outside, `Foundation` in such a package too.
2. **A file in no target:** the one module of that name in the repository. Two: `ambiguous`. No name of the file's own module can hide a module's name, so this is safe.

`dependencies:` of a target are not asked: the compiler accepts an import they do not list once the module was built. `products:` name targets and change no module's name.

### Files in no target

A file that only Xcode, XcodeGen, Tuist, Bazel or CocoaPods puts in a module belongs to a module Runes does not know. So do manifests, `Snippets`, and files `exclude:` takes out.

- Its imports are followed, as above. An `@_exported import` in one such file counts for all of them, because they are often one application.
- Its names are read in the modules it imports. A name that another file in no target declares may be its own module's, so it is `unfollowed`.
- The first time a use comes from such a file below a folder with a `*.xcodeproj`, a `project.yml` or a `Project.swift` that imports `ProjectDescription`, `onDiagnostic` gets `module-unknown` with that project as the file. Of several projects in one folder it names one: `project.yml`, because the others are made from it, else the first by name. A manifest reports nothing.

## What declares a name

| Declaration | Key |
|---|---|
| `struct`, `class`, `enum`, `actor`, `protocol`, `typealias` in a file | the name |
| the same, or an `associatedtype`, in a type | under the type |
| the same in an `extension` | under the extended type, in the file of the extension, for a type of a library too |
| `func`, `let`, `var` in a file | the name. It hides a type of another module; a use of it gives no edge. `import func M.f` does, as every import of one declaration |
| a method, a property, an `enum` case | a member of the type or of the extended type |
| `macro` | the name, apart from the types |

Backticks are not part of a name. A type declared in a function is recorded for the names in its own body and for nothing else. Its key keeps everything around it, as in `Card+local 12+Row`, so a name in `Row` is looked up in `Card` too. Nothing is taken from under an `ERROR` node or from a branch of `#if false`. Both branches of any other `#if` count.

**Who sees it.** `private` and `fileprivate`: the file. No word or `internal`: the module, and a file that imports it with `@testable`. `package`: the package, and a file of another one that imports the module with `@testable`. `public` and `open`: everyone who imports the module. A member of a type is seen in every file of a module when one of them imports the module that adds it, or a module that imports that one. A member of a protocol and a case of an `enum` have the access of their type; what an extension holds has the access of the extension where it writes none of its own (`public extension`, `private extension`). A type that cannot be seen hides nothing.

## What is a use

The line is the line the name starts on. Every form is a `path` hint with one candidate. `specifier` is what the file says, without backticks. `callForm` says which form it is, and `within` where it stands.

| Written | `callForm` | Edge to |
|---|---|---|
| a type in the place of a type: `let o: Order`, `[Order]`, `any P`, `some P`, `class A: B`, `where T: P`, `as? Order`, `is Order`, `throws(E)`, a type argument, that of an extended type too (`extension [Order]`) | `'swift-type'` | the file of the type |
| a capitalised name that begins an expression: `Order()`, `Order.shared`, `Order.self`, `case Part.list(…)`, `#selector(Order.f)` | `'swift-value'` | the file of the type |
| the same after `\`: `\Order.id`, and in `#keyPath(Order.id)` and `#selector(getter: Order.id)` | `'swift-key-path'` | the file of the type |
| each further name of a dotted one: `Outer.Inner`, `Order.empty` | as the first | the file that declares it: another extension of the type may. A member no file declares is `Order`'s own. `Order.$total`, the projected value of a property wrapper, is asked as `Order.total` |
| `Self.x`: `Self.empty`, `Self.Row()`, in the place of a type too | as the first | the file that declares `x`, read as if the name of the type around stood there. `Self` alone gives nothing, and `Self.self` is `Self` alone: in an extension the line of the extension leads to the type already |
| `extension Order` | `'swift-extended'` | the file of the type |
| `@Kept`, `@Rows`, `@Disk`, `@Kit.Kept`, `@AddInit` | `'swift-attribute'` | the file of the type, else of the macro |
| `#stringify(…)`, `#Kit::stringify(…)` | `'swift-macro'` | the file of the macro |
| `#externalMacro(module: "M", type: "T")` | `'swift-declaration'`, written `M.T` | the file of `T` in the module `M` |
| `import M`, with any attributes and access | `'swift-module'` | the module, when one owner holds all its files. Else `ambiguous`, with the files |
| `import struct M.T`, any kind, `M.T` or `M::T` | `'swift-declaration'` | the file of the declaration |
| `@Environment(\.act)`, `.environment(\.act, …)`, `.transformEnvironment(\.act)`, and the first name of a longer path, `\.act.x` | `'swift-environment'` | the file that adds `act` to `EnvironmentValues`, SwiftUI's or one the repository declares |
| `@FocusedValue(\.card)`, `@FocusedBinding(\.card)`, `.focusedValue(\.card, …)`, `.focusedSceneValue(\.card, …)` | `'swift-environment'`, written `FocusedValues.card` | the same for `FocusedValues` |

`M::T` is a dotted name whose first part can only be a module.

**A member named on a type** is one of the type itself: a `static` or `class` member, a case, a type. A property of a value is none, so `Duration.seconds(60)` does not lead to a `var seconds` an extension adds. A method counts, because `Order.save` without a call is the method itself. A `static` member of the same name comes before it, one of a superclass or a protocol too. That is right for a call, and wrong for the method itself with its value in the brackets, `Order.save(order)`.

**After `\`** it is the other way round: a property or a method of a value counts, and a `static` member does not. `\Order.Type.shared` names a member of the type, so it is read as `Order.shared`, a `'swift-value'`. `\Self.self` is `Self` alone.

**Where a dotted name ends.** Its first 32 names are uses. In an expression it ends after the first member with a small letter, because what follows is a member of a value: `Order.shared.count` gives `Order` and `Order.shared`. `[Order].Row` in the place of a type gives `Swift.Array.Row` and `Order`. `import os.log` gives the module `os`. `@Environment(\EnvironmentValues.act)`, with the type written out, gives the dotted name and no `'swift-environment'`.

**The `kind` of a use** is `import` for every import, `extends` for a type in the list after a colon, `construct` for `Order()`, `call` for a macro and `#externalMacro`, and `type-ref` for the rest and for each further name.

**`within`** holds the types around the use. An attribute of a type or an extension, the extended type and the list after a colon stand outside what they belong to. So do the type parameters and the `where` of a `struct`, `class`, `enum` or `actor`: in `class G<T> where T: Base { class Base {} }` the compiler takes the `Base` around. The `where` of a protocol or an extension stands inside.

**A `let` or a `var` an extension adds to a type of a library** counts as well: `Color.ink` leads to the file with `extension Color { static let ink }`. The type itself is `outside`. A function an extension adds does not count: the library may have one of that name, and the compiler picks by the types of the arguments. In swift-nio 12 of 17 such edges were wrong, all for `FileDescriptor.open`.

The body and the arguments of a macro are ordinary code: `#Preview { OrderView() }` uses `OrderView`.

**No use:**

- a name written with a small letter that begins an expression: `makeOrder()`, `order.total`;
- a member behind a dot alone: `.red`, `.init(x)`, `\.name` outside the environment and the focused values;
- a member of the value itself, `self.total`, and the same written `total`;
- the words of a condition (`#if os(Linux)`);
- the arguments of the language's own attributes, those whose name starts with a small letter: `@_spi(X)`, `@available(macOS 14, *)`, `@objc(Name)`;
- labels: `f(Order: 1)`, `(Order: 1)`, `case .a(Order: let x)`;
- names in comments, strings and regular expressions. `\(…)` in a string is code;
- a name the file itself binds there: a type parameter, a parameter, a variable, a type declared in the function. In the place of a type only the first and the last hide a type. A property wrapper on `x` binds its storage `_x` too, and a parameter of a closure written `$x` binds `x` and `_x`.

What is declared in a function holds in its whole block. For a type and a function that is the rule of the language. For a constant and a variable it costs a use: before its declaration and in its own value, as in `let Order = Order.load()`, the compiler takes the `Order` of another file, and Runes gives nothing.

## Which file a name leads to

For a name `N` in a file `F` of the module `M`. The first step that answers ends the search.

1. **The enclosing types, from the inside.** For each: a type parameter called `N`, of the type or of the extended type; then `N` in the type, in any of its extensions, in its superclasses and, inside a protocol or in an expression, in the protocols it adopts, each through its aliases and through every part of `A & B`. An `extension A.B` opens `B` and not `A`. The list after the colon does not see the type's own members, and does see those of an extension around it. The type parameters and the `where` of a type that is no protocol are read the same way.
   - In `extension P where Self: Q` the names of `Q` count too, in that extension alone: those of each part of `Q & R`, of an alias, of a class, and of what they inherit. They come with those of `P` and before the module. An associated type of either comes before an alias, and a class before both; two aliases are `ambiguous`. For `Self.N` a class comes after an associated type. `Q` itself is looked up in `P` first. `Self == S`, `Element: Q` and a `where` on a method open nothing.
   - A supertype from outside may hold an `N` nobody can see. The search goes on outward and binds what it finds, but for the names below that the supertype may hide.
   - An extension of a type inside another type also sees the type parameters of the outer one: in `extension Box.Inner` those of `Box`.
   - `extension [Order]`, `[K: V]` and `Order?` extend `Swift.Array`, `Swift.Dictionary` and `Swift.Optional`. For a type of a library the name with the module and the name alone are one type, unless the repository declares a type of that name the file sees.
   - An extended type from outside: the types the repository itself added to it; then a name it may hide ([below](#what-a-type-from-outside-may-hide)), `outside`.
   - A supertype from outside: the types the repository itself added to it. A name it may hide (`Element` in `struct S: Sequence`) is `outside`. Where the repository declares a type of that name the file sees, it is `unfollowed`, because the compiler may take either: in one and the same `S` it takes the repository's `Element` in one file and the `Element` it worked out for `Sequence` in another, by what it had looked at before.
   - In an expression, a member called `N` that is no type ends the search: no edge. A name that only `F` declares so is `F`'s own, as a type it declares is, and the answer is `F`. A member of such a value (`LIMIT.bitWidth`) is `F`'s too. A further name after a function is not: a function has no member, so the compiler looks for a type of that name.
2. **The module `M`:** a type called `N`. In an expression, a function or variable of the module called `N` ends the search. What only `F` declares so is `F`'s own by the same rule, and in a file of no target beside another's too.
3. **An import of `N` alone,** in `F`, or marked `@_exported` anywhere in `M` or in a module `F` sees. It leads to `N` in the module it names or in one that module passes on. Its module is outside, or no file of the repository declares `N` there: `outside`.
4. **The modules `F` imports whole,** and those `@_exported` by `M` and by them, to any depth, when they let `F` see `N`. Two of them: in an expression with a further name, the one that has it as a member or a nested type. None or both, or the place of a type: `ambiguous`. Where they give one type, the type itself or an alias of it, it is the one of the module `F` itself imports first, in every place; `@testable` changes nothing there, and of imports of the name alone the first counts too. When `F` reaches them only through other modules, they stay `ambiguous`. In this step and the one before, a module that declares `N` itself hides what it passes on: `Kit` with `@_exported import Core` and a `Row` of its own gives its own, unless `F` reaches `Core` another way too.
5. **In the place of a type,** the aliases and associated types of the protocols the enclosing types adopt.
6. **A module called `N`,** when a further name follows and `F` sees the module: the further name is read in it, from step 2 on.

An alias leads to its own file, and what follows it is read in the type it stands for. An alias called like its target does not find itself.

Extensions are bound to their types first, again and again until nothing changes, because `extension API.V2` may wait for a `V2` another extension declares. When an extension bound later brings a nearer type of the name, the binding starts again. A chain in which more than 64 extensions wait one for another is not followed to its end, and a member that only the rest declare is `unfollowed`.

### What a type from outside may hide

A type from outside brings its parameters, its associated types and its nested types into what inherits or extends it. Runes cannot read them, so it keeps a list of names that such a type often has (`Element`, `Key`, `Value`, `Wrapped`, `Output`, `Body` and others), and a table of the protocols a project names most, each with the names it brings, those of the protocols it inherits included.

A protocol of the table that has no `N` hides nothing: in `struct Speaker: Equatable` an `Output` is the repository's. One that has `N` hides it. A type that is not on the table may hide every name of the list: a class of a library, a protocol of a package, a struct that is extended (`extension Int`). The same holds for the three places that ask: a supertype, an extended type and what `Self` must be. A composition such as `Codable & Sendable`, and an alias of the repository to one, count part by part, and a protocol the repository declares itself, its own `Equatable`, is read like any other of its types. After the colon of an `enum` a raw value type (`String`, `Int`) brings `RawValue` alone.

| Protocols of | Read from | Counts in a file that imports |
|---|---|---|
| the standard library and Concurrency | `swift symbolgraph-extract`, Swift 6.4.4 on Linux | anything or nothing |
| Foundation | the same | `Foundation`, `FoundationEssentials`, `FoundationNetworking`, `SwiftUI`, `UIKit` or `AppKit` |
| Combine | developer.apple.com | `Combine` or `SwiftUI` |
| SwiftUI | developer.apple.com | `SwiftUI` |
| Observation | the same as Foundation | `Observation` or `SwiftUI` |

Without that import the name is taken for one nobody knows, and so is a name written with another module (`Kit.Sendable`).

### When a name leads nowhere

| Answer | When |
|---|---|
| `outside` | no step answered: a library gives the name. This is what `String` and `View` get |
| `ambiguous` | two files of different owners. Two files of one owner bind, as the two branches of an `#if` do |
| `unfollowed` | something Runes could not read may hold the name: the module of a file in no target; an unknown target whose name the file imports; a damaged file, below; a module with no file in the repository; a name that both a supertype from outside and the repository may declare, or that is imported alone from outside and from the repository. Also a function, a variable or a member with a capitalised name that another file declares, since those give no edge, alone or beside one of the file's own; and a further name after a function the file itself declares |

A generated file is not in the repository, so a name it declares is `outside`.

### Damaged files

A file with an `ERROR` or a missing token may declare less than it says, or in another place: a brace nobody opened puts the members of a class at the top of the file, and a brace nobody closed puts the next types of the file into the one before. The parser tells of it only where the braces stop fitting, long after the place.

- What it declares at its top before the first error stands, and what it declares there after it is only possible.
- When a `}` at the top closes nothing, some body before it was closed too early. Then only what stands before the end of the first body is certain, at the top and in every type.
- When the braces of a type or an extension with an error do not fit, the same holds in its body: what comes after the first body in it may belong to a type beside it, or to the file. When they fit, the types in it keep their place.
- Each name that follows a declaring keyword (`struct`, `class`, `enum`, `actor`, `protocol`, `typealias`, `associatedtype`, `macro`, `func`, `let`, `var`) is possible, anywhere in the text of the file: in the text of an error, in a string nobody closed, in a type. So is a name after a word that may be such a keyword cut short, but not in a comment or in a string closed on its own line: `"NIOAny is not Sendable: wrap it"` in one damaged file would silence every type of its module that adopts `Sendable`.
- A search that meets a possible name stops, `unfollowed`. So does one from inside a type that is itself only possible.
- A type with an error in its body may hold more members than it shows, so the names in its text count as possible members.
- Its uses are read wherever the tree shows no error. After a `"""` nobody closed, text of the string may read as code.

## Known limits

A wrong edge or a missing one can come from these. None is reported by itself, so each says what to do.

| Limit | What you can do |
|---|---|
| **A damaged file whose own names are cut.** `struct Ord` for `struct Order` declares `Ord`, and nothing says that `Order` was there. A brace missing in the first type of a type leaves the first type after it inside that one. | Ask `rootNode.hasError`, and check the edges around a file that has one. |
| **A name through what a type parameter or an associated type must be.** In `extension P where Element: Q` a bare name is not looked up in `Q`, but the compiler looks `Element.Foo` up there. Runes leads `Element.Foo` to the file of `Element`. So it does with `Self.Foo` in `extension P where Self == S`, where the compiler reads `Foo` in `S`. | Write the type itself, `S.Foo`, or check the edge. |
| **One name as two aliases of protocols.** Where a protocol and one it inherits both have an alias `Foo` and they differ, the compiler refuses the bare `Foo`, and for `Self.Foo` it goes by the names of the protocols. Runes takes the nearer. | Give the two aliases two names, or check the edge. |
| **A type nested in a type of a library.** In `class Panel: NSView` a bare `Style` may be `NSView.Style`. Runes binds it to the repository's own `Style` when there is one, and the edge is then wrong. So it is in an extension of a library's type: in `extension SymbolGraph.Symbol` a bare `Snippet` is the library's `SymbolGraph.Symbol.Snippet`. It takes three things at once: a supertype or an extended type from outside, one name, and a use without a dot. swift-docc has it twice in 22,065 edges, and silence there would take 308 right ones away. Kotlin has the same limit. | Write the library's type with its outer type, `NSView.Style`. |
| **How the types of a library inherit from each other.** An alias the repository adds in `extension Sequence` is found in `Sequence` and in the types that name it as a supertype, and not in `extension Collection`. Nor does the source say whether a supertype from outside is a class or a protocol. An alias added to it is taken for a member of a protocol, so in the place of a type a `Mark` at the top of the module comes before it. | Name the alias through the type that declares it, `Sequence.Mark`, or give it a name no other type has. |
| **An alias beside its type, imported in an `#if`.** A file imports two modules, one with `Lang` and one with `typealias Lang = M.Lang`, and the compiler takes the one imported first. Runes counts the imports of every branch of an `#if`, so where the first stands in a branch the compiler turns down, the edge leads to the other of the two files. | Write the module before the name. |
| **A name that a library and a module of the repository both give.** A file imports SwiftUI and `Kit`, and both have a public `Color`. In the place of a type the compiler refuses the bare name. In an expression it takes the one that fits, so `Color.red` may be SwiftUI's, and Runes leads to `Kit`. | Write `SwiftUI.Color` or `Kit.Color`. |
| **The names a library's type may hide** come from a list and a table ([above](#what-a-type-from-outside-may-hide)). A name of another library's type that is not on the list, a parameter or an associated type, called like a type of the repository gives a wrong edge. A package may declare a protocol under a name of the table: a file that imports it takes the table's word. | Check an edge to a type whose name a library's generic type or protocol may use. |
| **A type of the repository called like such a name gets no edge there.** A `Body` in a `View`, an `Element` in a `Sequence`, or a name of the list in an extension of a type that is not on the table (`extension Int`): the source does not say whose it is. | Write the module before the name, `Kit.Body`, or declare the relation by hand. |
| **A type of the system the repository declares in one branch of an `#if`.** Where `#if os(Windows)` holds `typealias ssize_t = Int`, a use of `ssize_t` leads there on every system, because both branches count. | Check an edge to a file that declares a system's name under `#if`. |
| **The `where` of the extension a member comes from.** `extension P where Self: Q { static func one() }` adds `one` to every type that adopts `P`, also to one that is no `Q`. Where another extension has a `one` for it, the edge may lead to the wrong one of the two when one owner holds both files. | Give the two members two names, or check the edge. |
| **An alias the compiler writes itself for an associated type leads to the protocol that declares it.** Nothing in the source declares such an alias, so `Galaxy.IDValue` leads to the protocol that declares `IDValue`. So do `Player.ID` and `Self.ID` in `struct Player: Identifiable { var id: Int64 }` when a protocol of the repository has an `ID`; else they lead to `Player`. | To have the edge at the type, write the alias in it: `typealias ID = Int64`. |
| **No edge does not mean unused.** A file whose functions or members alone are used by others has no edge to it. | Do not write a rule "nobody uses this" on these edges. |

## Left out

| What | Why |
|---|---|
| functions and variables of a file: `makeOrder()` | the compiler picks among all functions of that name by the types of the arguments, those of libraries too. In swift-nio 1,351 of 2,260 such edges inside one module were wrong, in XcodeGen 729 |
| a member through a value (`order.total`) and behind a dot (`.red`) | the source does not write the type. These are the only links between 11 to 40 of 100 pairs of files that the compiler joins |
| `self.total` | the type is known, but the same member written `total` is not followed, so one program would answer differently by its style. It adds little: with it 5,677 of 6,925 pairs of files are found in CodexBar and 4,782 of 7,200 in swift-docc, with `Self.x` alone 5,627 and 4,781 |
| projects of Xcode, XcodeGen, Tuist, Bazel, CocoaPods | each is a format of its own, and nobody has checked one against Xcode. Their files answer as "Files in no target" says |
| `Package@swift-6.2.swift` and other manifests for one compiler | four of the 22 projects have one, and in all four it names the same targets with the same folders |
| a manifest that changes a target after it wrote it: `package.targets[0].path = "x"` | none of the 30 public manifests read to check this does. Runes reads the target as it was written first |
| a folder whose name has an ending (`v1.0`), in a package of the tools 5.3 to 5.5 | those three versions take it for a resource and compile nothing in it, 5.6 and later compile it. Runes puts its files in the module for every version |
| `moduleAliases:` | one use in 22 projects, in a test project of Tuist |
| a folder that differs from the target's name only in case | none in 22 projects |
| `resources:` | the Package Manager takes a `.swift` file under a resource out of the module. In four projects no such file stands outside a `.docc` folder |
| links to folders | git lists the link and not what is behind it. swift-argument-parser shares one folder between two plugins this way |
| precedence groups and operators | in 22 projects no operator names a group from another file, and an operator's function is picked by types |
| names a macro adds, and `@dynamicMemberLookup` | the source does not hold them. They are `outside` |
| resources (`Image("logo")`, `Bundle.module`), bridging headers, storyboards | rules of Xcode and not of the language. Runes knows no Objective-C and no asset catalogue. A class a header of the repository declares is `outside`, though its module gives an edge |
| a name in a string: `NSClassFromString("App.Order")` | a string says nothing of what it is for |

## The language and its grammar

| | Swift |
|---|---|
| id | `swift` |
| ending | `.swift` |
| display name | Swift |
| grammar file | `tree-sitter-swift.wasm` |
| comment nodes | `line_comment`, `block_comment` |
| comment marks | `//`, `/*` |

`Package.swift` is a Swift file like any other. `.swiftinterface`, `.swift.gyb` and `.stencil` have no language: the first is written by the compiler and the other two are templates.

### The grammar

`konomanoasa/tree-sitter-swift` at `70ca9d371a42e999799e8284645a886cde4ab0f0`, with `generate: true`, one patch, `sparseTable: true` and `optimizedLexer: true` ([api.md](../api.md), "A lexer V8 can optimize").

The patch, `patches/tree-sitter-swift-forms-and-versions.patch`, does three things:

1. It reads six forms the grammar does not know: `@_documentation`, `@_lifetime`, `@_specialize`, `@specialized` and `@abi` with any words in their brackets, a name of one's own in `@available`, and `objectFormat` in `#if`.
2. It reads a number with a small `e` (`1e-6`) in the head of an `if`, `while`, `guard`, `switch` or `for`.
3. It reads `#if swift(…)` and `#if compiler(…)` as any other condition. The grammar decides these two by itself, as Swift 6.4.4 would, and gives a branch it turns down as one node of text, `inactive_code`, with no error. A rule would find nothing there, and a project in Swift 5 mode would be shown the wrong branch.

What this costs: a branch written for a Swift this grammar does not know shows an `ERROR`. That is the truth about it, and it is seen. In 22 projects it is three files more, against 300 hidden branches that now read, 209 of them in swift-collections with 16,523 lines. And `@available(iOS, *)`, which the compiler refuses, reads without an error, because a name of one's own may stand there. The other 292 of the author's 294 cases pass; the two that do not are these two.

**What the tree does not say.** Swift lets a project define operators and their precedence, so an expression with several operators is a flat list of operands and operators. Some sound forms still give an error, and a file with one is a damaged file, below:

- `yield` alone in `mutate { &b }`;
- `nonisolated(nonsending) @escaping` and `sending @escaping`;
- `#available(_name, *)`;
- an attribute before a `get` that has no body;
- ``@available(`swift` 1.0)``, which also loses the declaration under it;
- `#if` inside a branch of an `if` or a `switch` used as a value. After it the later members of a type read as declarations at the top of the file (one file of swift-testing, `ABI.EncodedIssue.swift`), which is why nothing a damaged file declares after its first error is taken for certain.

**Long nested text.** An `#if false` nobody closed, and long runs of `(`, of `#`, of `/*` nobody closed or of comment lines, take the parser long, and about four times as long for twice the text. Measured once: 16 KB of `(` took 3 s, 32 KB 11 s and 64 KB 48 s. A time budget stops it: a consumer that reads files it does not know passes `progressCallback`, as for any grammar. No file of the samples holds any of these. Types nested without end cost the reader too, so a type inside 64 others is read as a damaged body is.

### A smaller table

As generated, the grammar takes 21.4 MB (0.95 MB packed), because 94 cells of 100 in its parse table are empty. tree-sitter has a second, sparse form of the same table and uses it for the smaller states. `sparseTable: true` in a pin's `source` moves every row but the first two there, in `parser.c`, after `generate` and before the build. The trees are the same, node by node, on 1,971 files; the file takes 4.9 MB (0.68 MB packed); parsing takes a fifth longer.

The step is text in and text out, in the build recipe itself. It gives the same bytes on Linux and macOS. On Windows the recipe refuses every source build, this one too. A consumer that installs Runes from npm gets the built file. One that vendors Runes gets the step with `dist/grammars`, and needs what it needs today: the pinned `tree-sitter-cli`, or a filled cache.
