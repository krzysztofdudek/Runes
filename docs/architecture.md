# The architecture of Runes

What each kind of file is for, and where a new language goes. The stable names are in [api.md](api.md); what the readers of one language do is in `docs/languages/`.

## The parts

| Path | Holds | May import |
|---|---|---|
| `grammars/` | the grammar pins, their schema, the patches and the licence text of each grammar; never grammar bytes | nothing |
| `src/grammars/` | the language table, the manifest reader, the build recipe | nothing but the version |
| `src/ast/` | the parser host over an injected runtime, tree walks | `src/grammars/` but not its recipe `build.mts`, and the version |
| `src/relations/` | the symbol table, the resolver, path resolution, the file view, diagnostics | `src/ast/`, `src/relations/extractors/` |
| `src/relations/extractors/` | one language each: what a file declares, what it uses, where a written path leads | `src/ast/`, the files beside it, and from `src/relations/` only `file-view`, `diagnostics` and the type of `symbol-table` |
| `src/cli/`, `src/mcp/`, `src/testkit/`, `src/fs/` | the command table, the MCP server, the test kit, locks and atomic writes | see the README |
| `reference/relations/<language>/` | the cases that say which edges a language has | nothing |
| `corpus/` | public repositories at pinned commits and the edges they must give | nothing |

## The kinds of files of one language

| File | One responsibility |
|---|---|
| `<language>.mts` | the extractor: a tree in, declared keys and uses out. It opens no other file. |
| `<language>-resolve.mts` | a written path and the file that holds it in, one repository file or none out, and why there is none. It reads files only through the `FileSource` it is given. |
| `<a>-<b>-shared.mts` | what two languages read the same way |
| `<tool>-<what>.mts`, such as `bundler-alias.mts` | the settings of one kind of tool, read as text and never run |

A language that binds names needs more files: C# has five. Each still has one responsibility, named by its suffix.

An extractor never decides whether a path exists, and a resolver never sees a tree. What a resolver must know about other files (which files use a name) reaches it through keys that `declarations()` writes into the symbol table.

## Where a new language goes

1. **Reading.** A pin in `grammars/manifest.json`, a patch in `grammars/patches/` when the grammar needs one, its licence text in `grammars/licenses/`, and a row in `src/grammars/languages.mts`. The recipe, the published package and the checks take the pin from there.
2. **Relations.** `<language>.mts` and `<language>-resolve.mts`, one line in `extractors/registry.mts`, one branch in each of the two functions of `resolve-path.mts`, the language in `reference/relations/_reference-schema.yaml`.
3. **The proof.** Cases in `reference/relations/<language>/`, run by `test/relations/extractors/<group>-name-resolution-matrix.test.mjs`, and a repository in the corpus.
4. **The document.** `docs/languages/<name>.md` when the language has rules a consumer must know. `api.md` names it and does not repeat it.

The form a reference is written in travels in `callForm` of a `path` hint. The hint's `specifier` stays the path a person reads in the file, because consumers show it. Shell scripts are the exception: there it is the path from where Runes found that it starts.

## Stylesheets

CSS and SCSS share their syntax nodes, their addresses and their tools, so they share files. [languages/stylesheets.md](languages/stylesheets.md) holds the rules these files carry out.

| File in `src/relations/extractors/` | One responsibility |
|---|---|
| `css.mts`, `scss.mts` | the two extractors; each only puts together the readers below |
| `css-text.mts` | the address in a string or in a `url()` as CSS reads it, escapes included: where it starts, and whether Sass works it out |
| `css-dropped.mts` | which parts of a `.css` tree a browser throws away: after `//`, after an error, after a misplaced rule |
| `css-imports.mts` | `@import` of plain CSS, in both languages |
| `css-urls.mts` | addresses in values |
| `css-from.mts` | what CSS Modules and Tailwind write: `composes`, `@value`, `:import`, `var(… from …)`, `@reference`, `@config`, `@plugin` |
| `scss-loads.mts` | what Sass itself loads: `@use`, `@forward`, `@import`, `meta.load-css()`, `meta.load()` |
| `css-resolve.mts` | the file a stylesheet address names. `resolveCssAddress` holds the steps and takes the lookup at one place as an argument, so an asset address goes through the same steps |
| `css-url-resolve.mts` | the file an asset address names |
| `css-tool-module.mts` | the script `@config` and `@plugin` name |
| `scss-resolve.mts` | the file a Sass load names, by Sass's own order |
| `scss-tools-resolve.mts` | the file Vite and webpack take for a Sass load, which each look in an order of their own |
| `style-package.mts` | the stylesheet a package of the repository gives, from its `exports` and its fields. The conditions, the fields, the spellings of a path in `exports` and the lookup in the package's folder are arguments, so CSS and Sass ask the same reader |
| `style-project.mts` | the settings that govern a stylesheet: which tool and from which folder, its aliases, its load paths, and whether a relative address is read from the file it stands in |

`src/relations/embedded-views.mts` cuts a component into its languages. It holds the reader of `<script>` too, because a component is not TypeScript; the part that finds the elements in the text is exported from there, because the resolvers of [HTML](#html) ask it too.

Both extractors declare no keys: every address names its file, or stays `unfollowed`.

The settings of a package (`package.json`, workspaces, `imports`) come from the TypeScript resolver's reader, `makeTsResolveDeps`. A second reader of the same files could give a second answer.

### Less (not built yet)

Less shares with CSS what an address in a string or a `url()` is, and with every stylesheet the settings and the packages. Its syntax nodes and its order of lookup are its own. So its files stand beside those of CSS and use none of them. [languages/less.md](languages/less.md) holds the rules they carry out.

| File in `src/relations/extractors/` | One responsibility |
|---|---|
| `css-less-shared.mts` | an address as CSS reads it, escapes included, from a text and the place where that text starts, with no node; and one answer from the readings of several tools (`agreed`). Both move here from `css-text.mts` and `css-resolve.mts` and stay as they are |
| `less.mts` | the extractor; it only puts together the readers below |
| `less-text.mts` | the address in a string or in a `url()` of a Less tree: where it starts, and whether a variable stands in it |
| `less-loads.mts` | what Less itself opens: `@import`, `@plugin`, `data-uri()`, `image-size()` and its two neighbours; and which `@import` Less leaves in its output |
| `less-urls.mts` | addresses in values |
| `less-from.mts` | what CSS Modules and Tailwind write: `composes`, `@value`, `:import`, `var(… from …)`, `@reference`, `@config` |
| `less-resolve.mts` | the file a Less import names. Each tool's order is one list of steps, and the steps are written once |
| `less-file-resolve.mts` | the file `@plugin`, `data-uri()` and `image-size()` name: an exact name beside the sheet and in each folder of `paths` |

**Taken from others, and written once:**

| What | Where it stands | How Less gets it |
|---|---|---|
| the tools of the nearest folder, their aliases, `paths` and Angular's `includePaths` | `style-project.mts`, which reads them through `bundler-alias.mts` | `resolve-path.mts` hands in the settings of a file |
| the stylesheet a package or a folder with a `package.json` gives | `style-package.mts`, asked through `css-resolve.mts` | `resolve-path.mts` hands in the function. The conditions, fields and endings of Less are its arguments |
| the file of a plain address (`url()`, `composes`, an `@import` Less leaves in its output) | `css-resolve.mts`, `css-url-resolve.mts` | `resolve-path.mts` asks them, as for a `.css` file |
| the script Tailwind's `@config` names | `css-tool-module.mts` | the same |
| an address nobody can follow | the form `'computed'` | the same form |

No file of Less may use one of CSS, of a stylesheet's settings or of TypeScript (`languages-apart`). `less-resolve.mts` says in an interface of its own what it is handed, as `html-resolve.mts` does. So its orders can be tested on lists written by hand.

`less-file-resolve.mts` answers `undefined` for a `data-uri()` it does not find. `resolve-path.mts` then asks `css-url-resolve.mts`, because Less writes a `url()` there.

`resolver.mts` does not know the name of the language. `embedded-views.mts` learns one more `lang`, and `html.mts` one more `rel`.

## HTML

[languages/html.md](languages/html.md) holds the rules these files carry out.

| File | One responsibility |
|---|---|
| `extractors/html.mts` | the extractor: which attribute of which element loads a file |
| `extractors/html-address.mts` | the value of an attribute as HTML reads it: character references, white space, the addresses of a `srcset` |
| `extractors/html-templates.mts` | the signs and tags of other tools' templates |
| `extractors/html-resolve.mts` | the file an address of a page names: `<base>`, the start of the site, Vite's folders |
| `extractors/html-module-resolve.mts` | the file an `import` inside a page names: the import map, the browser's rules |
| `src/relations/embedded-views.mts` | the elements of a page or a component as an HTML tokenizer finds them, and the views cut from them: text in, places and views out |

`embedded-views.mts` cuts a page as it cuts a component. Angular's `templateUrl`, `styleUrl` and `styleUrls` are uses written in TypeScript, so `typescript.mts` gives them.

**Two readers of markup, and why.** The extractor reads the tree. `embeddedViews` is handed text and no parser, and a resolver never sees a tree, so both take the elements from the text. The finder stands in `embedded-views.mts`, exported for `html-resolve.mts` and `html-module-resolve.mts`. `src/relations/index.mts` does not hand it on, so it is no part of the stable API. The extractor and its neighbours do not ask it. A test compares the scripts, styles and `<base>` that the two readers find.

**Taken from others, and written once:**

| What | Where it stands | How HTML gets it |
|---|---|---|
| inline styles | the CSS extractor and its resolvers | a view, and the path of the page as the file that uses |
| Vite's `root` and `publicDir` | `bundler-alias.mts`, beside the aliases | `html-resolve.mts` asks it |
| the nearest `package.json` | `makeTsResolveDeps` | `resolve-path.mts` hands in the answer |
| the package or the alias of a name under Vite | `resolveViteName` in `typescript-resolve.mts`, beside the reading of `exports` | `resolve-path.mts` hands in the function |
| an address nobody can follow | the form `'computed'` | the same form |

**HTML's own:** what `/x.png` means. A stylesheet without a Vite or webpack configuration counts from its `package.json`; a page there says it does not know, because a plain server serves it from a folder of its own. For the same reason a page asks the public folder first, where a stylesheet answers `ambiguous`. An inline style follows its page.

`html-resolve.mts` may not use a file of TypeScript or CSS (`languages-apart`). `resolve-path.mts`, which knows every language, puts them together: it asks `html-module-resolve.mts` when a page wrote an `import`, and hands it `resolveViteName` of `typescript-resolve.mts`, which finds the package of a name. Which file Vite takes for a path stands in `html-resolve.mts` and is handed back to that function, so it is written once. No answer for a `.ts` or `.js` file asks either of them.

## Swift

Swift binds names over the whole repository, as C# does. [languages/swift.md](languages/swift.md) holds the rules these files carry out.

| File in `src/relations/extractors/` | One responsibility |
|---|---|
| `swift.mts` | the extractor; it only puts together the readers below |
| `swift-syntax.mts` | the names a node writes: segments, backticks, module selectors, modifiers |
| `swift-declares.mts` | the record of one file: what it declares, extends and imports, and what an error or a dead branch may hide |
| `swift-scope.mts` | the names a file binds by itself around a node: type parameters, values, types of a function |
| `swift-uses.mts` | names in the place of a type, in an expression, after `extension` and in an attribute |
| `swift-imports.mts` | imports |
| `swift-macros.mts` | macros by name, and the module and type `#externalMacro` writes |
| `swift-environment.mts` | the key paths of SwiftUI's environment and focused values |
| `swift-facts.mts` | the shape of the record, and its text in a key |
| `swift-manifest.mts` | the targets and the local packages a `Package.swift` writes, read as text |
| `swift-modules-resolve.mts` | the module of a file, its files, and the module an import names |
| `swift-types-resolve.mts` | the types of all records put together: extensions bound to their types, supertypes, aliases, members |
| `swift-resolve.mts` | the file a written name leads to, in the order of the language, or why there is none |

**How a name travels.** `declarations()` writes one key for each file, `file\t<record>`, which `SymbolTable.valuesOf` gives back with the files that wrote it: two files with the same text give one record and two files. `uses()` writes a `path` hint: the name as `specifier`, its form as `callForm`, and in `within` the types around it (`Card+Found`; in an extension `extension API.V2+Req`; in one that says what `Self` must be, `extension P where Q+Req`, so that two extensions of one type in one file stay apart). A type declared in a function has no key another file could write, so it stands there under the line it starts on, after everything around it (`Card+local 12+Row`), in the record and in `within` alike. `resolver.mts` hands `within` on, as it hands on `callForm`, and knows nothing of Swift. The Swift branch of `resolve-path.mts` takes the records out of the table and gives them to `swift-resolve.mts`, which sees neither the table nor a tree.

**One index for a pass.** `swift-resolve.mts` puts the records together when it is first asked, and again only after the table took a new declaration. Each question about a type and a name is answered once and kept. The module of a file is found once.

**One owner or none.** `swift-resolve.mts` answers with all the files a name may lead to. The branch in `resolve-path.mts` turns them into one file when one owner holds them all, as it does for a package of Java, and into `{ split }` when not. So `import Core` and a type with a declaration in each branch of an `#if` need no rule of their own.

A Swift use is a `path` hint and not a `symbol` hint, because a symbol hint would need the resolver to know Swift's modules, access and extensions, and `resolver-languages` lets no other language in.

## Shell scripts

[languages/shell.md](languages/shell.md) holds the rules these files carry out. `bash` and `zsh` share a grammar, an extractor and a resolver.

| File | One responsibility |
|---|---|
| `extractors/shell.mts` | the extractor: walks a script in the order it runs, keeps the values of variables and the current folder, and hands out the uses |
| `extractors/shell-path.mts` | what a word of a script is as a path: its text without quotes, and where it starts |
| `extractors/shell-command.mts` | which word of a command names a file: words that run another command, `source`, shells and interpreters with their options |
| `extractors/shell-tools.mts` | what other tools write in a script: ShellCheck's line, `load` of bats, `install=` of a `PKGBUILD` |
| `extractors/shell-resolve.mts` | the file a path of a script names, or why there is none |

**How the start of a path travels.** The extractor works out where a path starts and puts it in `callForm`: `'script-file'`, `'script-root'`, `'script-process'`, `'script-part'`, or `'computed'`, which stylesheets have too. `specifier` is the path from that start. So the resolver sees no tree and no variable, and no consumer has to carry a new field.

**Two candidates, one use.** A ShellCheck line gives the path of the author first and the path of the command second, or the other way round when the start of the command's path is known. `load x` of bats gives `x.bash` first and `x` second. The walk over candidates that every language uses picks the first that binds.

**Which files end in this path.** `repo-layout.mts` answers `filesNamed(name)`: every file of the project with that last name. It is the one owner of this list. It walks the `FileSource` it is given, once for a resolver and only when the first path asks. `shell-resolve.mts` gets the function from `resolve-path.mts`, as `include-resolve.mts` gets its folders, and compares the ends itself.

The walk is not the one that finds `include` folders and `composer.json`. That one passes over `vendor` and folders with a dot, stops at a depth of 12 and after 50 000 folders. A rule that says "exactly one" may not overlook a file, so this walk has no such limits. It passes over `.git` and `node_modules`. On a disk a symbolic link counts when it leads to a file, as it does in a listed view.

`FileView` keeps its five methods. A sixth would ask every consumer that writes its own view for an index of its own.

**Two languages on one grammar file.** The manifest pins a file once, under `bash`. `buildGrammars` and `verifyGrammarFiles` take `zsh` in `only`, and `checkRuntimePins` of the test kit takes it in `languages`: an id without a pin of its name stands for the pin of the file that its row in the language table names. An id with neither is an error in all three. Without this, a consumer that builds every language of the table, as Yggdrasil and the tests of Runes do, would stop at `zsh`.

**Types.** `shell`, `shell-path`, `shell-command` and `shell-tools` are `reader`, and `shell-resolve` is `path-resolver`. `resolver.mts` does not know the name of the language.

## The boundaries

What must not reach what, and what breaks when it does. The law in `.lawcheck/` is written from this list, and [the last section](#the-law) names what holds each line.

| Boundary | What breaks without it |
|---|---|
| `src/grammars/` uses no other part. `src/ast/` uses `src/grammars/` alone, without the recipe. Both take the version from `src/version.mts`. | A consumer that vendors `dist/grammars` would have to take the rest with it. |
| `src/relations/`, `src/ast/` and `src/grammars/` never use `src/cli/`, `src/mcp/`, `src/testkit/` or `src/fs/`, nor the other way round. The exception is `src/testkit/runtime/`, which reads the grammar manifest. | The same, for each subpath. |
| Under `src/relations/`, `node:fs` is imported by `file-view.mts` and `exact-case.mts` alone. | A resolver that reads the disk by itself sees build output, and the same commit gives other edges on another machine. |
| A file in `extractors/` does not name `diskFileView`. The disk is the default of the public functions, in `index.mts` and `resolve-path.mts`. | A resolver whose caller forgets the files reads the disk without a word, and the view the consumer chose does not hold. |
| A network call stands in `src/grammars/build.mts` alone. A child process starts there and in `src/mcp/`, `src/testkit/` and `src/fs/`. | Runes promises no network and no program at run time of its readers. |
| No file imports `web-tree-sitter` as a value. | Trees and parsers would come from two copies of the runtime. |
| A file of `src/` imports no other package. | A consumer installs nothing beside Runes. The import would work here, where the development dependencies are, and fail there. |
| A file in `extractors/` does not use `resolver`, `resolve-path`, `repo-layout` or `index` of `src/relations/`. | One language could change how all of them are resolved. |
| A language's files do not use another language's. What two share has a file of its own: `lines`, `scope-walk`, `types`, `<a>-<b>-shared`, `jvm-same-package`. | A fix in one language would move the edges of another. |
| `extractors/registry.mts` and `resolve-path.mts` are the only places that know every language. `resolver.mts` still knows C#, Ruby and Java by name, and takes no new one. `repo-layout.mts` knows C, C++, PHP and Ruby, whose resolvers need facts about the whole repository. Shell scripts ask it for files by name, which belongs to no language. | A new language would be spread over the resolver. |

These hold for the files of stylesheets, HTML and shell scripts.

| Boundary | What breaks without it |
|---|---|
| Readers (`css-text`, `css-dropped`, `css-imports`, `css-urls`, `css-from`, `scss-loads`) use no resolver and no `style-project`. | Whether an address counts as a use would depend on the files around it. |
| Resolvers (`css-resolve`, `css-url-resolve`, `css-tool-module`, `scss-resolve`, `scss-tools-resolve`, `style-package`) and `style-project` use no `web-tree-sitter` type and no reader. | An answer about a path could not be tested without a tree. |
| Files named `css-` do not use files named `scss-`. The other direction is free. | A reader of plain CSS would depend on how Sass is read. |
| `style-project.mts` alone reads the configuration of a build tool for stylesheets, through `bundler-alias.mts`. | Two readers of one configuration would disagree. |
| Less (not built yet): the readers (`less-text`, `less-loads`, `less-urls`, `less-from`) use no resolver; the resolvers (`less-resolve`, `less-file-resolve`) use no `web-tree-sitter` type and no reader; none of them uses a file of CSS, of SCSS or of a stylesheet's settings, and no file of these uses one of Less. | A fix for CSS would move the edges of Less without a word in `resolve-path.mts`, the one place where languages meet. |
| `embedded-views.mts` uses nothing of the repository. | A consumer's view of a component or a page would depend on how a language is read. |
| `html.mts`, `html-address.mts` and `html-templates.mts` use no resolver and no `embedded-views.mts`. | Whether an address counts would depend on the files around the page. |
| `html-resolve.mts` and `html-module-resolve.mts` use no `web-tree-sitter` type, no reader and no other language. | An answer about a page could not be tested without a tree, and a fix in TypeScript or CSS would move the edges of pages. |
| `shell.mts`, `shell-path.mts`, `shell-command.mts` and `shell-tools.mts` use no resolver and no list of files. | What a script says would depend on the files around it, and a consumer's cache of it would be wrong. |
| `shell-resolve.mts` uses no `web-tree-sitter` type and no reader, and takes the list of files from its caller. | The rule "exactly one file" could not be tested on a list written by hand. |

These hold for the files of Swift:

| Boundary | What breaks without it |
|---|---|
| Readers (`swift-syntax`, `swift-declares`, `swift-scope`, `swift-uses`, `swift-imports`, `swift-macros`, `swift-environment`) use no resolver and no manifest. | What a file states would depend on the files around it, and a consumer's cache of it would be wrong. |
| Resolvers (`swift-modules-resolve`, `swift-types-resolve`, `swift-resolve`) use no reader, no `web-tree-sitter` type and no symbol table. They get the records and a `FileSource`. | The order of lookup, the hardest part, could not be tested on records written by hand. |
| `swift-manifest.mts` is given the text of a manifest and gives back what it writes. It looks for no file. | The same manifest would mean another thing on another machine. |
| `swift-modules-resolve.mts` alone says which module a file is in. | Two answers to one question, as with two readers of one configuration. |

Three older files cross the line between reader and resolver. `ruby.mts` uses `ruby-resolve.mts` and `rust.mts` uses `rust-resolve.mts`, for the names of keys. `csharp-resolve.mts` uses `csharp.mts`, whose keys it decodes. The law draws the line for every language and names these three files as they are.

## The law

[Lawcheck](https://github.com/krzysztofdudek/Lawcheck) holds the boundaries. `.lawcheck/law.yaml` gives each file a type, and each type a list of the types it may use. `lawcheck explain <path>` prints both, also for a file that does not exist yet. `lawcheck check` judges a change. `npm run law` judges every file and plants the mistakes that the law must catch (`.lawcheck/faults.mjs`); CI runs it in a job of its own.

### The types

A list holds what the code uses today, and what this page and [languages/stylesheets.md](languages/stylesheets.md) give to each file. A type without a list holds files whose uses Lawcheck does not read, or `dist/`, which the compiler writes.

Two types gather others and pass their rules on to them: `source` holds everything in `src/` but the recipe, and `relations`, inside it, holds `src/relations/` but the two files that read the disk. No file stops at either; `known-part` refuses one that does. A file of JavaScript or TypeScript in `scripts/` or `tools/` without a type, whatever its ending, is refused by Lawcheck itself (`required`).

| Type | Files | Why it stands apart |
|---|---|---|
| `source` | `src/` without the recipe | gathers the types that share its rules |
| `version` | `src/version.mts` | every subpath takes it, and it takes nothing |
| `grammars` | `src/grammars/` without the recipe and the index | a consumer that vendors `dist/grammars` takes nothing else with it but the version |
| `grammars-index` | `src/grammars/index.mts` | the public names. It hands on the recipe too, so `src/ast/` may not use it, or it would reach the recipe that way |
| `grammar-build` | `src/grammars/build.mts` | the one file that downloads. `src/ast/` may not use it, or a parser would bring the network along |
| `ast` | `src/ast/` | a tree without the relations |
| `relations` | `src/relations/` without `file-view.mts` and `exact-case.mts` | gathers the types that never touch the disk |
| `relations-index` | `src/relations/index.mts` | the public names. It may use every part of the relations, and nothing of `cli`, `mcp`, `testkit` or `fs` |
| `path-dispatch` | `src/relations/resolve-path.mts` | one of the two places that know every language. It uses resolvers and no reader |
| `resolver` | `src/relations/resolver.mts` | the languages it knows by name are a closed list, held by `resolver-languages` |
| `repo-layout` | `src/relations/repo-layout.mts` | facts about the whole repository, for resolvers |
| `symbol-table` | `src/relations/symbol-table.mts` | readers' keys go in and resolvers read them, so it knows neither |
| `diagnostics` | `src/relations/diagnostics.mts` | any resolver may report through it, so it knows none |
| `file-source` | `src/relations/file-view.mts`, `exact-case.mts` | the two files under `src/relations/` that read the disk |
| `embedded-views` | `src/relations/embedded-views.mts` | it finds the elements of a text and cuts it into views. It uses nothing, so a component and a page are cut the same way. The resolvers of a page ask it for `<base>` and the import map |
| `registry` | `extractors/registry.mts` | the other place that knows every language. It uses readers and no resolver |
| `reader` | `extractors/<language>.mts` and the files a reader is cut into: `kotlin-recover`, and of stylesheets `css`, `scss`, `css-text`, `css-dropped`, `css-imports`, `css-urls`, `css-from`, `scss-loads`, of Less (not built yet) `less`, `less-text`, `less-loads`, `less-urls`, `less-from`, and of Swift `swift`, `swift-syntax`, `swift-declares`, `swift-scope`, `swift-uses`, `swift-imports`, `swift-macros`, `swift-environment` | a file in `extractors/` that no other type names is a reader, so a new language needs no change of the law |
| `old-reader` | `extractors/ruby.mts`, `rust.mts` | an exception inside `reader`: they take the names of keys from their resolver. A file leaves this type and none joins it |
| `shared-reading` | `types`, `lines`, `scope-walk`, `jvm-same-package`, `*-shared` in `extractors/` | what several languages have in common, such as `css-less-shared` (not built yet). It uses no language |
| `path-resolver` | `extractors/*-resolve.mts` | a path and the files in, a file out. It uses no reader. What a page says of its own addresses it takes from `embedded-views`, as text and never as a tree |
| `name-binder` | `extractors/csharp-resolve.mts` | an exception: C# binds names, not paths, through the keys `csharp.mts` writes. A file leaves this type and none joins it |
| `settings` | `*-alias`, `*-range`, `*-manifest`, `csharp-msbuild`, `csharp-project`, `csharp-reach` in `extractors/` | settings of a build tool or a package, read as text and never run |
| `facts` | `extractors/*-facts.mts` | the record of one file, written by a reader and read by a resolver. It uses nothing, so neither reaches the other through it |
| `style-resolver` | `css-resolve`, `css-url-resolve`, `css-tool-module`, `scss-resolve`, `scss-tools-resolve`, and of Less (not built yet) `less-resolve`, `less-file-resolve`, in `extractors/` | like `path-resolver`, but it asks `style-project` about a build tool and may not use `settings` itself |
| `style-package` | `extractors/style-package.mts` | the one reader of the stylesheet a package gives. What CSS and Sass ask differently comes as arguments, so it uses neither `style-project` nor a resolver of stylesheets |
| `style-project` | `extractors/style-project.mts` | the one reader of a build tool's configuration for stylesheets |
| `cli`, `mcp`, `testkit`, `fs` | the folder of that name in `src/` | subpaths that a consumer vendors one by one. `mcp` uses `cli`; `testkit` uses both |
| `runtime-pins` | `src/testkit/runtime/` | the one part of `testkit` that reads the grammar manifest |
| `built` | `dist/` | the compiler writes it. `src/` may not use it |
| `test` | `test/` | tests run against `dist/`, which is what a consumer gets, and may not use `src/` |
| `script` | `scripts/` | commands of this repository. They use `dist/` and not `src/`, as the tests do |
| `vendor-tool` | `tools/vendor.mjs` | a consumer copies this one file, so it uses no other. The tests that run a copy hold this too; the law says it while the file is being written |
| `project-file` | `package.json`, `tsconfig*.json`, the workflows | tests read these files, and a list can allow only what has a type |
| `grammar-pins` | `grammars/` | pins, their schema, patches and licence texts. Lawcheck gives a binary file no type, so it does not see grammar bytes; `.gitignore` keeps them out |
| `expected-edges` | `reference/relations/`, `corpus/` | what the readers and resolvers are measured by |
| `document` | the pages at the top and in `docs/` | where the words for people go |
| `architecture` | this page and `.lawcheck/law.yaml` | the two change together |

`embedded-views` uses nothing, so no resolver reaches a reader, a tree or the disk through it. The list of `path-resolver` holds for every language, so a resolver of another language may take `embedded-views.mts` too. In the same way nobody reaches through `facts` what their own list refuses.

`.lawcheck/faults.mjs` plants the mistakes each type must refuse, such as a reader that uses a resolver, a resolver that uses a reader or the symbol table, or a page's resolver that uses the one of TypeScript.

### The rules

A list of types says which part uses which. These rules hold what a list cannot see. Each is a script in `.lawcheck/rules/`.

| Rule | Holds | On | What breaks without it |
|---|---|---|---|
| `known-part` | a file belongs to a type of its own, and not only to one that gathers others | `source`, `relations` | a file of no known kind has no list, so it may use anything |
| `built-ins-only` | a file loads Node's own modules and files of the repository, and `web-tree-sitter` only by `import type` | `source`, `grammar-build`, `vendor-tool` | a consumer installs nothing beside Runes, so another package is missing there |
| `no-disk` | no file loads `node:fs`, in any form of loading, or uses `createRequire`, which looks for packages on the disk; no file of `extractors/` names `diskFileView`, so what a resolver reads is a required argument of it | `relations` | a resolver that reads the disk by itself sees build output, and the same commit gives other edges on another machine |
| `no-network` | no file loads a network module or names `fetch` or `WebSocket`, called or handed on | `source` | the promise in the README, no network at run time |
| `no-program` | no file loads `node:child_process` or `node:cluster` | `version`, `grammars`, `grammars-index`, `ast`, `file-source`, `relations`, `cli` | reading code would start a program on the consumer's machine |
| `no-tree` | no import of `web-tree-sitter`, a type included | `path-resolver`, `name-binder`, `settings`, `facts`, `style-resolver`, `style-package`, `style-project` | an answer about a path could not be tested without a parser |
| `languages-apart` | in `extractors/`, a file uses only files of its own language, by the first word of its name, and what several share | `reader`, `path-resolver`, `name-binder`, `settings`, `facts`, `style-resolver`, `style-package`, `style-project` | a fix in one language would move the edges of another |
| `resolver-languages` | the resolver takes `csharp`, `csharp-reach`, `csharp-resolve`, `java-resolve` and `ruby-resolve` from `extractors/`, and no other language | `resolver` | a new language would be spread over the resolver |
| `law-in-document` | this page names each type and each rule | `architecture` | nobody dares to change what nobody explained |

`languages-apart` lets a file named `scss-` use one named `css-`, and not the other way round. It lets stylesheets use `typescript-resolve.mts`, because the settings of a package have one reader. Files named `less-` have neither freedom: what they need of the others, `resolve-path.mts` hands them. `bundler-alias.mts` and `semver-range.mts` belong to no language.

`built-ins-only` and `test/ast.test.mjs` both refuse `web-tree-sitter` as a value. The test reads `dist/`, which is what a consumer gets. The rule answers in the source, and for every other package too.

What the law does not hold:

- That an extractor takes only the type of `symbol-table.mts`. A list does not tell a type from a value.
- A module or a file named by a variable, and `fetch` unpacked from `globalThis`, `getBuiltinModule` from `process` or `createRequire` from the whole of `node:module`. All are seen in review.
- That no view of the disk reaches `extractors/` under another name: from a new function of `file-view.mts` or `exact-case.mts`, or through a name put together at run time. `no-disk` looks for the name `diskFileView`.
- That `repo-layout.mts` makes no view of the disk. `no-disk` refuses `diskFileView` in `extractors/` alone.
- That a stylesheet's resolver leaves a build tool's configuration to `style-project.mts`. The law keeps `settings` from it, and cannot see it read the file through its `FileSource`.
- That a file does what its type says. `lawcheck explain` prints the sentence, and a person or an agent reads it.
