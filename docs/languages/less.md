# Less (not built yet)

Runes 1.4.0 reads in `.less` files the stylesheets, images, fonts and scripts they name: `@import` with all its options, `@plugin`, `url()`, `data-uri()`, `image-size()` and what CSS Modules write. The build tools look for these files in different orders. Runes looks the way each configured tool does. It gives an edge where they find the same file, and says so where they do not.

Until this is built, `getLanguageForExtension('.less')` answers `null` and a `.less` file gives no uses. It can already be a target: a script that imports `./a.less` and a component with `styleUrl: './a.less'` have their edges.

Plain CSS addresses in a Less file follow [stylesheets.md](stylesheets.md). This page holds what is Less's own.

## What a consumer does

| To get | Do |
|---|---|
| any Less | ship `less` with the grammars. **A consumer that names its grammars one by one and parses every file that has an extractor fails on the first `.less` file until it does.** `buildGrammars` without `only`, or with the ids of `LANGUAGES`, takes it by itself |
| edges from a `.less` file | parse it as any language; nothing else to call |
| edges from `<style lang="less">` | read `embeddedViews`, which gives such an element as a view in `less` |

A Less file declares no keys. A consumer stores nothing new.

## The language

| | Less |
|---|---|
| id | `less` |
| ending | `.less` |
| display name | Less |
| grammar file | `tree-sitter-less.wasm`, 246 KB |
| comment nodes | `comment` for `/* */`, `js_comment` for `//` |
| comment marks | `/*`, `//` |

The grammar comes from `jimliang/tree-sitter-less` at commit `e5ae6245f841b5778c79ac93b28fa4f56b679c5d`, MIT, with two patches. It builds on `tree-sitter/tree-sitter-css` at commit `98c7b3dceb24f1ee17f1322f3947e55638251c37`, MIT.

1. `patches/tree-sitter-less-1.patch` is the work of braininteractive, MIT. Its notice travels with it.
2. `patches/tree-sitter-less-2.patch` is Runes' own. It reads `//` inside a value as the comment it is, `all` in `:extend()`, lookups in maps, and a `url()` over several lines. It also keeps a long run of `f(*` from taking gigabytes.

The pin has `generate: true` and `optimizedLexer: true` ([api.md](../api.md), "A lexer V8 can optimize"). With the optimizer off, a process that read 300 small files took 705 MiB. With it on, it took 198 MiB; the CSS reader took 144 MiB and the SCSS reader 146 MiB for the same files.

Of 3343 different `.less` files from 15 npm packages, 5 have an error in their tree. Three of them hold `:not ([tabindex])` with a space, and two are broken files.

### The node names are not those of CSS and SCSS

The grammars of CSS and SCSS share their node names. Less has its own, so a rule that asks about all three languages names both.

| What | In CSS and SCSS | In Less |
|---|---|---|
| `@import` | `query_statement` | `import_statement` |
| a string | `string` | `string_value`, also for `~"a"` |
| `url(a.png)` | `url` | `call_expression` with the `function_name` `url` |
| `color: red` | `property_declaration` | `declaration` |
| a variable, `$a: 1` or `@a: 1` | `variable_declaration` | `declaration`, with the variable as its `property_name` |
| the braces of a rule | `declaration_block` | `block` |
| a rule | `rule_set` | `rule_set` |
| `/* */` and `//` | `block_comment`, `inline_comment` | `comment`, `js_comment` |

An `@{name}` inside a quoted string has no node. It shows in the text of the string alone.

### What the grammar does not read

These give an error in the tree: a string over several lines without `\`, `(~".x")` as a selector, `!ie`, `@scope`, `border-${a}-b`, a mixin whose name starts with a digit, `@container @a (…)`, `@media #ns.m()[@a]`, and `:not (` with a space. A comma in the default value of a parameter splits that parameter in the tree without an error, when `;` stands between the parameters.

`@compose` and `@use` of Less 5 are not read. Less 5 is a trial release.

## What is a use

The line of a use is the line its address starts on.

| Written | `callForm` |
|---|---|
| `@import "a"`, `@import 'a'`, `@import ~"a"`, `@import url(a)`, `@import url("a")`, with any of `reference`, `less`, `once`, `multiple`, `optional`, and any media or condition after the address | `'less-import'` |
| the same with `inline` | `'less-inline'` |
| an `@import` that Less leaves in its output (below) | `'style-import'` |
| `@plugin "a"`, `@plugin (options) "a"`, `@plugin url("a")` | `'less-plugin'` |
| `data-uri("a.svg")`, `data-uri("image/svg+xml", "a.svg")` | `'less-data-uri'` |
| `image-size("a.png")`, `image-width("a.png")`, `image-height("a.png")` | `'less-image'` |
| `url(a.png)`, `url("a.png")` in the value of a property, a variable, an argument, a default of a parameter, a map or a detached ruleset | `'url'` |
| `src("a.png")` and a bare string in `image-set()`, in the same places | `'url-string'` |
| `composes: x from "a.css"`, `@value a from "a.css"`, `:import("a.css") { }`, `var(--x from "a.css")` | `'style-from'` |
| `@reference "a.css"` (Tailwind) | `'style-import'` |
| `@config "a.js"` (Tailwind) | `'style-tool'` |
| any of these with a variable in the address: `"@{a}/b"`, `url(@a)`, `url($a)`, `"@{m[k]}"` | `'computed'` |
| `--x: url(a.png)`, or the `initial-value` of `@property`, when the address has no scheme and starts with neither `/` nor `~` | `'computed'` |

The hint is `{ kind: 'path', specifier, callForm }`, one candidate, with the dependency kind `'import'`.

`specifier` is the address as the file writes it. In the four `less-` forms nothing is decoded, because Less decodes nothing there: `\61` and `%20` name files with these characters in their names. In the other forms the escapes are read as in CSS. A `'computed'` hint is always `unfollowed`.

**An `@import` counts wherever it stands.** Less reads every import before it works anything out. So one in a mixin nobody calls, behind `when (false)`, in a rule, in `@media` or in an unused detached ruleset loads its file too. It also counts under an `ERROR` node.

**Which `@import` Less leaves in its output:**

- one with the option `css`, unless `less` or `inline` stands beside it. Of `css` and `less` the last one wins;
- one whose address holds `css` right behind `.`, `#`, `&` or `?`, at its end or before a `?` or `;`: `a.css`, `a.css?v=1`, `x?css`. The case counts: `a.CSS` is loaded by Less. `less` and `inline` win over this too;
- one without white space right after the word: `@import"a"`, `@import(reference)"a"`, `@import/* c */"a"`.

Such an import counts only at the top level of the file, after rules as well, because Less moves it up. Inside any block it gives no use: in a rule and in `@media` the browser drops it, and in a mixin only a call puts it into the output. Neither does one with the option `reference`, which Less drops, nor `@import ~"a.css"`, which Less writes without its quotes.

**`@plugin` is Less's own.** The same word in a `.css` or `.scss` file belongs to Tailwind and is looked up in another way.

**No use at all:**

- an empty address, `url(#id)`, `?x=1` alone, and `data:`;
- anything in a comment. `//` opens one inside a value too: in `a: 1px, //"q"; @import "b";` the import is part of the comment. `//@magento_import` is a comment;
- an address in a string: `content: "url(a.png)"`, `~"url(a.png)"`;
- a `url()` in a selector, in the condition of an at-rule or in `@namespace`;
- a broken `url()`, as in CSS: one with a space inside an address without quotes, for one;
- a mixin call, a variable, a map, `:extend()` and a function of a plugin. The file does not say which of its imports a name comes from, and the `@import` already gives the edge.

## Which file Less loads

For `'less-import'` and `'less-inline'`.

**Before the search:**

1. An address with a scheme (`https:`) or `//` at its start is `outside`. So is `npm://a/b`, which a plugin of Less reads, unless `a` is a package of the repository: then it is `unfollowed`. A name with `::` belongs to Magento and is `unfollowed`, and so is a pattern (`*`).
2. `\` reads as `/`. `?` and `#` end the name. Nothing else is changed.

**Whose answer counts.** The tools are those whose configuration lies in the nearest folder at or above the file that has one: Vite, webpack or Angular. Next.js counts as webpack. Each looks in its own order below, and a tool that finds nothing contradicts nobody. Two different files are `ambiguous`. Without any configuration three readings are asked: Less alone, webpack and Vite.

**The name Less gives a file.** Less adds `.less` to a name unless it ends in a dot and lower-case letters: `theme-3.3` gives `theme-3.3.less`, and `jquery.ui` stays `jquery.ui`. With `inline` it adds nothing. This name is `N` below, and `P` is the address joined to the folder of the file.

| Step | Less alone | webpack (less-loader) | Angular | Vite |
|---|---|---|---|---|
| 1 | `N` beside the file | `N` beside the file | `N` beside the file | an alias |
| 2 | `N` in each folder of `paths` | `N` in each folder of `paths` | `N` in each folder of `paths` | beside the file: `P`, `P.less`, `P.css`, then the folder `P` |
| 3 | | an alias | the `paths` of a tsconfig, for the exact name | a package |
| 4 | | beside the file: `P`, `P.less`, `P.css`, then the folder `P` | beside the file: `P`, then the folder `P` | `N` in each folder of `paths` |
| 5 | | a package | a package | |

- **`P` itself** counts for webpack only when it ends in a dot and lower-case letters. With a file `x` and a file `x.less` beside each other, `@import "x"` takes `x.less` under webpack and Angular and `x` under Vite.
- **`paths` holds for `./a` and `../a` too.** Only `N` is looked for there: no `.css`, no folder.
- **A folder** gives the stylesheet its `package.json` names in `less`, `style` or `main`, in that order. Angular reads `style`, then `sass`. After the fields webpack alone takes `index.less` and `index.css`.
- **An alias** leads to a place that is looked up as step "beside the file" of its tool. In Vite an alias that leads to no file ends the search. An alias that cannot be read stops nothing, and only a miss at the end is `unfollowed` because of it.
- **`?` and `#`:** Vite finds nothing for an address that holds one.
- **`~`:** webpack takes off everything up to the last `~`. `~a` alone skips steps 1 and 2. Vite and Angular know no `~`. Where neither finds anything, the address is read as webpack reads it, as in CSS.
- **`/a.less`:** webpack and Vite count it from the folder of their configuration. Vite does not look in `public/`. A Vite configuration that sets `root` leaves it `unfollowed`. For Less alone and for Angular `/` is the root of the disk, so without webpack and Vite it is `outside`.

**A package of the repository** is bound by the rules TypeScript imports have. With `exports`, the first condition that holds decides, in the order of the file: `less`, `style` and `default` for webpack and Vite, `style`, `sass`, `less` and `default` for Angular. webpack and Vite add `.less` and `.css` to what is written without an ending. Vite holds `import`, `production` and `development` too, and when one of them leads to another stylesheet, the answer is `ambiguous`. A path that `exports` does not list is found by no tool. Without `exports`: the fields and the index of a folder as above, and for a path the lookup at that place. Angular adds no ending.

**A name a `package.json` declares as a dependency from outside** ends the search of the tool that reaches it as `unfollowed` when a later step of that tool finds a file. So `ui/a` in a folder of `paths` is an edge under webpack and `unfollowed` under Vite, which takes the dependency first.

**Nothing found:** `outside` for a path that leaves the repository or goes through a `node_modules/` it does not hold, for a declared dependency, and for a name after `~` that is no package of the repository. `unfollowed` for everything else. Less also looks in the folder it was started from. Runes does not know that folder, so a file found only there is `unfollowed`.

No tool adds a `_`, and none decodes `%20`.

### Where `paths` is read

| Where | What is read |
|---|---|
| `vite.config.*` | `css.preprocessorOptions.less.paths` |
| `angular.json` | `stylePreprocessorOptions.includePaths` of the project whose `root` holds the file |
| `webpack.config.*` and `next.config.*` | nothing. When the text holds both `lessOptions` and `paths`, the list is there and not read |

The list is read in the forms the load paths of Sass are, and never run. A list that cannot be read leaves an address `unfollowed` for a tool that reaches it: an edge from an earlier step stays, and a later step gives none.

## Which file the other forms name

| `callForm` | Where |
|---|---|
| `'less-data-uri'` | the exact file beside the sheet, then in each folder of `paths`. When it is in neither, Less writes `url()` in its place, so the steps of `'url'` follow |
| `'less-image'` | the exact file beside the sheet, then in each folder of `paths`, then `unfollowed` |
| `'less-plugin'` | below |
| `'url'`, `'url-string'` | [stylesheets.md](stylesheets.md), "Which file an asset address names". One exception stands under this table |
| `'style-import'`, `'style-from'` | [stylesheets.md](stylesheets.md), "Which file a stylesheet address names". `paths` does not count |
| `'style-tool'` | [stylesheets.md](stylesheets.md), "Which script Tailwind names" |

**The exception.** For a bare `url(img/a.png)` that both an alias and a file beside the sheet take, webpack takes the alias in the sheet it starts from, and the file beside in a sheet that another one loads. The file does not say which of the two it is. Where webpack is asked and the two files differ, the answer is `ambiguous`.

**A plugin.** Less adds `.js` to a name unless it ends in a dot and lower-case letters. A name that starts with neither `.` nor `/` and does not end in `.js` is asked in each folder first with `less-plugin-` before its last part: `@plugin "d/p"` takes `d/less-plugin-p.js`, then `d/p.js`. The folders are that of the file and those of `paths`. `index.js` in a folder does not count. No tool puts an alias on such a name. When nothing is found, a bare name is a package: `unfollowed` for one of the repository, `outside` for any other. A path is `unfollowed`.

**From which file an address counts.** Less has no sign for a sheet that is only ever loaded by another, as the `_` of Sass is. Runes reads every address from the file it stands in. This is what the tools do in a loaded sheet:

| Form | webpack | Vite | Angular | Less alone |
|---|---|---|---|---|
| `@import` that Less loads, `@plugin` | the file | the file | the file | the file |
| `url()`, wherever its value travels | the file | the file | the file | the starting sheet |
| `@import "a.css"`, `@import url(a.css)`, `@import (css) url(a.css)` | the file | the file | the file | the starting sheet |
| `@import (css) "a.css"` | the file | the starting sheet | the file | the starting sheet |
| `data-uri("a.svg")` | the file | the file | the file | the starting sheet |
| `data-uri("image/svg+xml", "a.svg")`, `image-size()` and its two neighbours | the file | the starting sheet | the file | the starting sheet |
| `image-set("a.png" 1x)`, `composes … from`, `@import"a.css"` | the starting sheet | the starting sheet | the starting sheet | the starting sheet |

Asked of Less 4.9.1, less-loader 13.1.3 with webpack 5.114.2 and css-loader 7.1.5, Vite 8.4.5 and the application builder of Angular 22, on 23 December 2026.

## Less in other files

| File | What happens |
|---|---|
| `<style lang="less">` in Vue and Svelte | a view in `less`, under the path of the component. Addresses count from the component |
| `<style lang="less" src="./a.less">` with nothing inside | the CSS view with `@import "./a.less";` that `<style src>` gives |
| `<link rel="stylesheet/less" href="a.less">` in a page, or `rel="stylesheet"` with `type="text/less"` | a use, as a `<link rel="stylesheet">` is |
| `styleUrl: './a.less'` in Angular | a use since 1.3.0 |
| `import './a.less'`, `import s from './a.module.less'` | a use of the script since before 1.3.0 |
| `@import "a.less"` in a `.css` or `.scss` file | as stylesheets.md says. Neither CSS nor Sass adds `.less` to a name |

`a.module.less` is an ordinary Less file. What CSS Modules write counts in every `.less` file, as it does in CSS.

## Known limits

| Where | What happens | What you can do |
|---|---|---|
| a loaded sheet, in the rows of the last table that say "the starting sheet" | the tool reads the address from another folder. The edge is wrong if a file of that name stands in both places | write the address through an alias, or write `url()` |
| a project that runs `lessc` without `--rewrite-urls=all` | `url()` and `data-uri()` count from the starting sheet. In 32 projects 3417 relative addresses lead to a file beside the sheet and 15 only to one beside the starting sheet | set `rewriteUrls` |
| `webpackImporter: "only"` of less-loader | webpack then asks an alias before the file beside, and Runes keeps the file beside | write the alias under a name no folder has |
| a plugin with a file lookup of its own (`less-plugin-glob`, OpenUI5's `rootPaths`) | it may take any address elsewhere | check an edge of such a project against what the plugin gives |
| a name of `@value` inside an address | the tools put its value there, and Runes does not | rename the value |
| a run of thousands of `[;` | the runtime of the parser throws a `RuntimeError`, as PHP can. 9 KB of `[; ` is enough | parse in a process you can start again |

## Left out

| What | Why |
|---|---|
| an address with a variable, even one that has a single definition in the file | `modifyVars` and a sheet that loads this one can both replace it. In 12 projects 28 of 3623 imports hold one |
| `additionalData`, `globalVars` and `modifyVars` | the text stands in a configuration, not in the sheet |
| `composes: x from v` where `@value v: "a.css"` gives the name | none of 32 projects writes it in Less |
| `<style type="text/less">` in a page | only Less running in the browser reads it |
| `styles` in `angular.json` and in a component | uses of other languages, as for CSS |
| `.config`, `.variables` and `.overrides` of Semantic UI | they are Less under names of their own. They can be targets, and no use is read from them |
| the module lookup of Magento and `//@magento_import` | the order of modules and themes stands in PHP and XML |
