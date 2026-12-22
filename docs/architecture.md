# The architecture of Runes

What each kind of file is for, and where a new language goes. The stable names are in [api.md](api.md); what the readers of one language do is in `docs/languages/`. A line marked `(not built yet)` is designed and has no code; the change that builds it removes the mark.

## The parts

| Path | Holds | May import |
|---|---|---|
| `grammars/` | the grammar pins, their schema and the patches; never grammar bytes | nothing |
| `src/grammars/` | the language table, the manifest reader, the build recipe | nothing but the version |
| `src/ast/` | the parser host over an injected runtime, tree walks | `src/grammars/` |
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

1. **Reading.** A pin in `grammars/manifest.json`, a patch in `grammars/patches/` when the grammar needs one, and a row in `src/grammars/languages.mts`. The recipe, the published package and the checks take the pin from there.
2. **Relations.** `<language>.mts` and `<language>-resolve.mts`, one line in `extractors/registry.mts`, one branch in each of the two functions of `resolve-path.mts`, the language in `reference/relations/_reference-schema.yaml`.
3. **The proof.** Cases in `reference/relations/<language>/`, run by `test/relations/extractors/<group>-name-resolution-matrix.test.mjs`, and a repository in the corpus.
4. **The document.** `docs/languages/<name>.md` when the language has rules a consumer must know. `api.md` names it and does not repeat it.

The form a reference is written in travels in `callForm` of a `path` hint. The hint's `specifier` stays the path a person reads in the file, because consumers show it.

## Stylesheets (not built yet)

CSS and SCSS share their syntax nodes, their addresses and their tools, so they share files. [languages/stylesheets.md](languages/stylesheets.md) holds the rules these files carry out.

| File in `src/relations/extractors/` | One responsibility |
|---|---|
| `css.mts`, `scss.mts` | the two extractors; each only puts together the readers below |
| `css-text.mts` | the value of a string or of a `url()` as CSS reads it, escapes included |
| `css-dropped.mts` | which parts of a `.css` tree a browser throws away: after `//`, after an error, after a misplaced rule |
| `css-imports.mts` | `@import` of plain CSS, in both languages |
| `css-urls.mts` | addresses in values, and the keys about custom properties |
| `css-from.mts` | what CSS Modules and Tailwind write: `composes`, `@value`, `:import`, `var(… from …)`, `@reference`, `@config`, `@plugin` |
| `scss-loads.mts` | what Sass itself loads: `@use`, `@forward`, `@import`, `meta.load-css()`, `meta.load()` |
| `css-resolve.mts` | the file a stylesheet address names |
| `css-url-resolve.mts` | the file an asset address names |
| `css-tool-module.mts` | the script `@config` and `@plugin` name |
| `scss-resolve.mts` | the file a Sass load names, by Sass's own order |
| `scss-package.mts` | the stylesheet a package of the repository gives Sass |
| `style-project.mts` | the settings that govern a stylesheet: which tool, its aliases, its load paths, its public folder |

`src/relations/embedded-views.mts` holds the reader of languages inside a component. The reader of `<script>` moves there from `typescript.mts`, because a component is not TypeScript.

Both extractors declare into one namespace of the symbol table, `stylesheet`, as Java and Kotlin share `jvm`: a custom property set in a `.css` file is used in a `.scss` file.

The settings of a package (`package.json`, workspaces, `imports`) come from the TypeScript resolver's reader, `makeTsResolveDeps`. A second reader of the same files could give a second answer.

### What this makes room for

Nothing in this table is built with stylesheets. It says which part a later language takes as it is.

| Language | Takes | Needs of its own |
|---|---|---|
| HTML | `embeddedViews` (one view per element is the shape its scripts and styles need), the `url` form, `css-url-resolve.mts` for addresses that start with `/`, asset files in the catalogue | a grammar pin with a patch, its own extractor |
| Less | `css-text.mts`, `css-urls.mts`, `css-imports.mts`, `style-project.mts`, the `stylesheet` namespace, the `lang` of a style block | its grammar and its own order of looking for files |
| Swift | the catalogue's count per language | binds names, not paths, so it follows C# and Kotlin and takes nothing from here |
| YAML | a patch in the manifest, as CSS, JSON and TOML have one; files known by name (`fileNames` of `LanguageDef`, which [JSON](languages/json.md) and [TOML](languages/toml.md) use) | its endings and names |
| shell | the pin `bash`, which is there already | a row in the language table |

## The boundaries

What must not reach what, and what breaks when it does. The law of the repository is written from this list. The first group holds in the code today.

| Boundary | What breaks without it |
|---|---|
| `src/grammars/` uses no other part. `src/ast/` uses `src/grammars/` alone. | A consumer that vendors `dist/grammars` would have to take the rest with it. |
| `src/relations/`, `src/ast/` and `src/grammars/` never use `src/cli/`, `src/mcp/`, `src/testkit/` or `src/fs/`, nor the other way round. The exception is `src/testkit/runtime/`, which reads the grammar manifest. | The same, for each subpath. |
| Under `src/relations/`, `node:fs` is imported by `file-view.mts` and `exact-case.mts` alone. | A resolver that reads the disk by itself sees build output, and the same commit gives other edges on another machine. |
| A network call stands in `src/grammars/build.mts` alone. A child process starts there and in `src/mcp/`, `src/testkit/` and `src/fs/`. | Runes promises no network and no program at run time of its readers. |
| No file imports `web-tree-sitter` as a value. | Trees and parsers would come from two copies of the runtime. |
| A file in `extractors/` does not use `resolver`, `resolve-path`, `repo-layout` or `index` of `src/relations/`. | One language could change how all of them are resolved. |
| A language's files do not use another language's. What two share has a file of its own: `lines`, `scope-walk`, `types`, `<a>-<b>-shared`, `jvm-same-package`. | A fix in one language would move the edges of another. |
| `extractors/registry.mts` and `resolve-path.mts` are the only places that know every language. `resolver.mts` still knows C#, Ruby and Java by name, and takes no new one. | A new language would be spread over the resolver. |

These hold for the files of stylesheets and are not built yet:

| Boundary | What breaks without it |
|---|---|
| Readers (`css-text`, `css-dropped`, `css-imports`, `css-urls`, `css-from`, `scss-loads`) use no resolver and no `style-project`. | Whether an address counts as a use would depend on the files around it. |
| Resolvers (`css-resolve`, `css-url-resolve`, `css-tool-module`, `scss-resolve`, `scss-package`) and `style-project` use no `web-tree-sitter` type and no reader. | An answer about a path could not be tested without a tree. |
| Files named `css-` do not use files named `scss-`. The other direction is free. | Less, which takes the `css-` files, would bring Sass along. |
| `style-project.mts` alone reads the configuration of a build tool for stylesheets, through `bundler-alias.mts`. | Two readers of one configuration would disagree. |
| `embedded-views.mts` uses no extractor and no resolver. | HTML could not take it as it is. |

Two older files cross the line between reader and resolver: `ruby.mts` uses `ruby-resolve.mts` and `rust.mts` uses `rust-resolve.mts`, for the names of keys. A law that draws that line names them as they are, or draws it for stylesheets only.
