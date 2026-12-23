# Stylesheets: CSS and SCSS

Runes reads in `.css` and `.scss` files the stylesheets, images, fonts and scripts they name: `@import`, `url()`, `src()`, `image-set()`, what CSS Modules and Tailwind write, and in a `.scss` file what Sass loads. Where the browser and the build tools agree on a file, Runes gives an edge. Where they disagree, it gives none and says so. Runes 1.2.0 answered `null` for both endings; its readers of TypeScript, JavaScript, Vue and Svelte already gave an edge to a stylesheet that a script imports.

This page says what a consumer does to get the edges, what counts, which file each address leads to, and where the answer can be wrong.

## What a consumer does

| To get | Do |
|---|---|
| any CSS or SCSS | ship `css` and `scss` with the grammars. **A consumer that names its grammars one by one and parses every file that has an extractor fails on the first stylesheet until it does.** `buildGrammars` without `only`, or with the ids of `LANGUAGES`, takes them by itself |
| edges from a stylesheet | parse it as any language; nothing else to call |
| edges from the styles of a component | read `embeddedViews` in place of `sfcScriptView`, and keep the uses of several languages for one path |

A stylesheet declares no keys, so nothing has to be read before it and a consumer stores nothing new.

## The languages

| | CSS | SCSS |
|---|---|---|
| id | `css` | `scss` |
| endings | `.css` | `.scss` |
| display name | CSS | SCSS |
| grammar file | `tree-sitter-css.wasm` | `tree-sitter-scss.wasm` |
| comment nodes | `block_comment` | `block_comment`, `inline_comment` |
| comment marks | `/*` | `/*`, `//` |

`getLanguageForExtension('.css')` answers `'css'` and `getLanguageForExtension('.scss')` answers `'scss'`. Every other function of the language table follows from the two rows.

Both grammars come from `P233/tree-sitter-scss` at commit `5b999b4ae9279d668d74eae9780a4c02625b9cdc`, which holds one table and two entries. The runtime takes the first entry of a file, so CSS needs a file of its own.

- **SCSS** is the repository as it stands: `dir: "."`, `generate: false`, no patch.
- **CSS** is `dir: "css"`, `generate: true`, `optimizedLexer: true` (below) and one patch, `patches/tree-sitter-scss-css-entry.patch`. The patch adds the folder `css/` with the second entry, and one line to `grammar.js` so that `.b&`, `&&` and `b:hover&` are read.

The two grammars have the same node names, so one rule can ask about both languages.

### A lexer V8 can optimize

tree-sitter's generator writes a pragma into `parser.c` that turns the compiler's optimizer off when the lexer has more than 300 states. The author of the SCSS grammar takes it out of their `parser.c`. CSS is generated here, so the pragma came back with it, and the lexer of the CSS file, one WebAssembly function, was 208 KB where that of SCSS is 98 KB.

V8 paid for it. After a few files it optimizes the lexer, and in Node 24 it keeps, at each place where jumps meet, one slot per jump for each value they bring. Its memory grows with the square of the jumps to one place. The size of the function matters little: two made-up functions of 47 KB took 12 MiB with 400 such jumps and 58 MiB with 1,600. The CSS lexer had 2,510, SCSS has 666.

`optimizedLexer: true` in a pin's `source` takes the pragma out before the build, whether `parser.c` was generated or comes from the repository. The recipe stops when it does not find the lines it knows. The pins of `css`, `kotlin` and `cpp` have it. What V8 took to optimize the largest function, and the peak of a whole process over up to 300 small files:

| Grammar | Jumps to one place | Function | V8 in Node 24 | V8 in Node 22 | Process, Node 24 | Process, Node 22 |
|---|---|---|---|---|---|---|
| CSS | 2,510 → 670 | 208 → 98 KB | 670 → 92 MiB | 138 → 35 MiB | 729 → 147 MiB | 263 → 135 MiB |
| Kotlin | 2,192 → 904 | 141 → 88 KB | 579 → 157 MiB | 72 → 30 MiB | 616 → 203 MiB | 193 → 141 MiB |
| C++ | 1,823 → 991 | 106 → 62 KB | 488 → 85 MiB | 59 → 21 MiB | 470 → 163 MiB | 187 → 134 MiB |

SCSS takes 143 MiB in Node 24 by the same measure. The trees are the same, node by node, damaged files included.

The tests read every shipped grammar and fail when more than 1,200 jumps lead to one place of a function. The highest now is Bash with 1,102, which costs V8 155 MiB. That file is built by its author and comes from npm, so the recipe does not touch it.

**`//` in a `.css` file is not a comment.** The grammar shows an `inline_comment` node, and the browser reads the start of a rule that swallows what follows. So `commentTypes` of CSS leaves `inline_comment` out, and every such node in a `.css` file marks a mistake of the author. The CSS entry also accepts Sass syntax without an error: a tree without errors does not prove that a file is CSS.

## What is a use

The line of a use is the line its address starts on. For `from v` it is the line of `from`.

| Written | In | `callForm` |
|---|---|---|
| `@import "a.css"`, `@import url(a.css)`, `@import src("a.css")`, with any layer, scope, condition or media after it | CSS; in SCSS the forms Sass leaves in its output | `'style-import'` |
| in SCSS, `@import "a.css"` or `@import url(a.css)`, the first of a list, `.css` at the end of the address and nothing but spaces before it | SCSS | `'style-import-css'` |
| `@reference "a.css"` (Tailwind) | both | `'style-import'` |
| `composes: x from "a.css"`, each `from` of a list | both | `'style-from'` |
| `@value a from "a.css"`, and `from v` where `@value v: "a.css"` gives the name | both | `'style-from'` |
| `:import("a.css") { }` | both | `'style-from'` |
| `var(--x from "a.css")` | both | `'style-from'` |
| `url(a.png)` in the value of any property, of `@font-face` or of another block | both | `'url'` |
| the same right behind a bracket or another character than a space, a comma or a colon: `image-set(url(a.png) 1x)` | SCSS | `'url-nested'` |
| `url(a.png)` where Sass holds a value beside a property: in a variable, a map, after `@return`, as the default of a parameter, among the arguments of `@include` and `@content`, in `with (…)` and in what `@each` goes through | SCSS | `'url-value'` |
| the same right behind such a character: `@include m(url(a.png))` | SCSS | `'url-value-nested'` |
| `src("a.png")` and a bare string in `image-set()`, in the same places; in SCSS also `URL(a.png)`, and a `url()` with a comment, a modifier or an escaped quote in or behind its string | both | `'url-string'` |
| the same in a custom property, `--x: url(a.png)`, or in the `initial-value` of `@property`, when the address has no scheme and starts with neither `/` nor `~` | both | `'computed'` |
| `@config "a.js"`, `@plugin "a"` (Tailwind) | both | `'style-tool'` |
| `@use`, `@forward`, `meta.load-css()`, `meta.load()` | SCSS | `'sass-use'` |
| `@import "a"`, each item of the list Sass loads itself | SCSS | `'sass-import'` |
| any of these with a variable, `#{…}` or a calculation in the address | SCSS | `'computed'` |

The hint is `{ kind: 'path', specifier, callForm }`, one candidate, with the dependency kind `'import'`. `specifier` is the address with its escapes read and nothing else changed: `../base/\61 .css` gives `../base/a.css`, and `?v=1`, `#x` and `%20` stay in it. A `'computed'` hint carries the address as it is written and is always `unfollowed`: the sheet alone does not say which file it names.

**A name of `@value`** is read as `postcss-modules-values` replaces it, for css-loader and Vite alike:

- `@value a from v` takes the definition of `v` that is in force where it stands. `composes: x from v` and `:import(v)` take the last one of the sheet, wherever it stands.
- `@value w: v` gives `w` what `v` holds at that place. A name taken from another file, or given anything else than one string or one such name, holds no address.
- The tools replace a name inside a string too: beside `@value a: red`, `composes: x from "./a.css"` asks for `./red.css`. Such an address gives no use.
- A list of names over several lines counts only in parentheses.

**These forms count in every sheet,** whatever its name: a project may treat each `.css` file as a module, as Ring UI does. In an ordinary sheet nothing else looks like them, because each needs its own word and `from` with an address, or a `:import()`. Runes does not check what the tool refuses for another reason, such as `composes` in a nested rule or under `:global`: that build fails, and the address still says which file was meant.

**No use at all:**

- an empty address, `url(#id)`, `?x=1` alone, and `data:` (the content is in the address);
- `from global`, `composes` without `from`, `@value p: "a.css"` that no `from p` reads, and `compose-with … from`: the tools know `compose-with` for the classes of the sheet alone;
- an address of `url()` or `@import` that holds a name of `@value` as a whole word (`url(./a.png)` beside `@value a: red`): the tools put the value in its place;
- in a `.scss` file, a `url()` in `@if`, `@debug`, `@warn` or `@error`, and a plain `@import` inside a rule or a block;
- an address in a string (`content: "url(a.png)"`), in a selector, in a comment (a source map included), in the condition of `@supports` or `@container`, in `@namespace` and in `@-moz-document`;
- a broken `url()`: with a space in an address without quotes, a comment in such an address or before a string, `var()`, or a second string. A comment after the string, `url("a.png" /* x */)`, and url modifiers, `integrity("…")`, do no harm;
- `@source`, `@tailwind`, `@apply` and the `source("…")` of an `@import`, which hold a pattern or a name and not a file (the `@import` itself counts);
- every name: a class, `--x`, `@keyframes`, a font, a layer, `$x`, a mixin, a function, `@extend`. The stylesheet does not say which file a name comes from.

### What a browser throws away, in a `.css` file

| Where | No use from |
|---|---|
| `//` between rules | everything up to the end of the next rule with a block, addresses in that block included |
| `//` in a block | everything up to the next `;` or closed block. The grammar puts a `//` that stands right after `{` outside `declaration_block`, as a child of the rule |
| an error at the level of the sheet | every `@import` after it, and the next block |
| `@import` inside a block | that `@import` |
| `@import` after a rule that counts | that `@import`. Counting are every style rule, `@namespace`, `@media`, `@supports`, `@container`, `@layer` with a block, `@scope`, `@starting-style`, `@font-face`, `@font-feature-values`, `@font-palette-values`, `@keyframes` with any prefix, `@counter-style`, `@property`, `@page`, `@position-try`, `@view-transition`, `@function`, `@custom-media`, `@mixin` and `@when` |
| `@layer a, b;` or a stray `;` between two `@import` | the second. Before the first `@import`, `@layer a, b;`, `@charset` and `@supports-condition` do no harm |
| `@import "a.css", "b.css"` | both |
| `@import` with anything after its address that is no layer, condition or media, such as `)` or the next at-rule when the `;` between them is missing | that `@import`: a browser takes it for media that never match |
| a rule whose keyword is written with an escape (`@m\65 dia`) | every `@import` after it: the keyword is not read |
| `@import` with no `;` and something after it (the grammar adds a `MISSING` node) | that `@import` |

`@theme`, `@tailwind`, `@source`, `@value` and any other rule a browser does not know do not count. webpack and Tailwind take some imports of this table that a browser does not; Runes gives none.

A `.scss` file has other rules, because Sass writes the CSS anew. Runes takes a load wherever the tree shows it, under an `ERROR` node too, since one missing `}` makes the whole file one error and a misplaced `@use` does not compile anyway. A plain CSS `@import` counts at the top level of the sheet, whatever stands before it.

## Which file a stylesheet address names

For `'style-import'` and `'style-from'`. The first step that answers ends the search. A file is found only under the exact case of its name.

**Whose answer counts.** Build tools alone read an address from the root, an alias and a `~`. There Runes takes the tools whose configuration lies in the nearest folder that has one, Vite, webpack or both, and reads the address the way each of them does. Two different files are `ambiguous`. A tool that finds no file does not contradict the other.

1. **Outside.** A scheme (`https:`, any other) or `//` at the start: `outside`. A scheme before a relative path (`data-url:./a.png`, a pipeline of Parcel): `unfollowed`. `npm:` is taken off and the rest goes to step 7.
2. **The name.** `?` and `#` end it, except a `#` at the start, which step 6 reads. `%20` is a space. A `%` without two hex digits stays as written. A pattern (`*`) is `unfollowed`, and so is an address with a space at its start or end: a browser and webpack take the space off, postcss-import and esbuild do not.
3. **Beside the sheet.** `./a.css`, `../a.css` and a bare `a.css` are joined to the sheet's folder: that very file, then the name with `.css` added. A path that climbs out of the repository is `outside`.
   - A bare address whose first name is also a package (`@import "ui"`, `@import "ui/a.css"`, `@reference "ui"`): Tailwind takes the package and the others the file. A package of the repository makes it `ambiguous`, a declared dependency `unfollowed`. When the package of the repository has no stylesheet for the address, Tailwind finds nothing and the file stands. When the package names one that is not there, the answer is `unfollowed`, because a build may write it. `tailwindcss` is always the package. `'style-from'` has no such exception.
   - An alias of step 6 that takes the address too. Vite and webpack ask it for the address as written before they look in the folder, so the alias wins: `part/a.css` with the key `part`, and `./part/a.css` with the key `./part`. In one form they differ: for a bare `@import` webpack asks the folder first. An alias that leads to no file ends the search. Only css-loader still reads a bare name after `from` in the folder. Where both tools are configured, each knows its own aliases alone, and two different files are `ambiguous`. Without either tool, an alias of `paths` that takes a bare address to another file makes it `ambiguous`.
4. **A folder.** Its `index.css`, or the stylesheet its `package.json` names in `style` or `main`. When two of them are there and differ: `ambiguous`. The same goes for a field `css`, which webpack alone reads, and for `exports` where neither `style` nor `main` is set, which Vite alone reads. A field that names a stylesheet which is not there makes the address `unfollowed`.
5. **`/a.css` and `~/a.css`.** From the folder of the nearest Vite or webpack configuration at or above the sheet, and where there is none, from the folder of the nearest `package.json`: the file, the file with `.css`, the folder. Only the bundlers read such an address, so in a folder `style` goes before `main`, and `main` before `index.css`.
   - `/a.css`: Vite takes `public/a.css`, then an alias, then its root. webpack takes its root, then an alias. Without a configuration a file in the root and another in `public/` are `ambiguous`, and one in `public/` alone is `unfollowed`, because the project may not be Vite's.
   - `~/a.css`: webpack takes the `~` off, so its root comes first, and then an alias for `/a.css` or `~/a.css`. Vite knows only an alias for it, and without one the address is `unfollowed`. Neither looks in `public/`.
   - In `'style-from'` both tools ask an alias first, and neither looks in `public/`.
   - A Vite configuration that sets `root` or `publicDir` leaves `/a.css` `unfollowed`, and so does the lack of both a configuration and a `package.json`.
6. **An alias,** asked with the address as written: Vite's and webpack's, from the nearest folder that has a configuration of either. Babel's do not apply to stylesheets. tsconfig `paths` apply only where neither tool has a configuration at or above the sheet, and the first substitution that is there counts. A package of the same name makes such an address `ambiguous`: Vite and Tailwind know no `paths`. The target of an alias is the file, the file with `.css` or the folder, as in step 5. Where an alias gives another name (`x: 'ui'`), that name is read beside the sheet and then as a package. `#a.css` reads the `imports` of the nearest `package.json`, with the conditions `style` and `default`. An alias that cannot be read stops nothing: the search goes on, and only a miss at the end is `unfollowed` because of it.
7. **A package of the repository,** bound by the rules TypeScript imports have, one `~` at the start taken off. With `exports`: the first of the conditions `style` and `default` in the order of the file, and a path it does not list is `unfollowed`. Vite holds `import`, `production` and `development` too: when one of them leads to another stylesheet, `ambiguous`. A target written without an ending takes `.css`. Without `exports`: `style`, then `main` when it names a stylesheet, then `index.css`; for a path, the file, the file with `.css`, the folder of step 4. A `style` without an ending takes `.css` as well. A `style` or a `main` that names a stylesheet which is not there ends the search as `unfollowed`: Vite and webpack take the next one only until a build has written the file. Only webpack reads a field `css`, and it reads it first: when it names another file than the one found this way, `ambiguous`; when nothing else is found, `unfollowed`.
   - webpack alone reads `~a/b.css`. It takes the `~` off and asks an alias, the folder of the sheet and then the packages, so a folder `a` beside the sheet goes before a package `a`. webpack asks an alias for the address as written (`~a`) last, and first in `'style-from'`. Vite has no other reading.
8. **Nothing found.** `unfollowed` for a path, for an alias that cannot be read, for a bare name that ends in `.css` and has no `/`, and for any bare name under a PostCSS configuration (`postcss.config.*`, `.postcssrc*`, `postcss` in `package.json`) that gives `postcss-import` a `path` or a `resolve`. Any other bare name is a package: `outside`.

A `_` is never added to a CSS name. That is Sass's habit.

## Which file an asset address names

For `'url'` and `'url-string'`. Steps 1 and 2 as above, then:

1. The exact file beside the sheet, with or without `./`. No ending is added and a folder is never a target. An alias that takes the address too goes before that file, as in step 3 above.
2. `/a.png`, `~/a.png`: step 5 above, for the exact file. For `/a.png` webpack asks an alias before its root, as Vite does.
3. An alias, then a package of the repository: steps 6 and 7 above, for the exact file. The conditions of `exports` are not those of a stylesheet. For a file of a `url()` Vite holds `import`, `browser`, `module`, `default` and the mode of the build, `development` or `production`; webpack with css-loader holds `browser`, `webpack`, `default` and the mode. Neither holds `style`. Each tool of the folder is read in each mode, and without a configuration both tools are. Two different files are `ambiguous`, and a reading that finds no file makes the address `unfollowed`.
4. Nothing found: `outside` when the first name is a declared dependency, else `unfollowed`.

The target needs no grammar: any file the `FileView` lists can be one.

**A relative address in a custom property** names one file to the browser, which reads it where `var(--x)` stands, and another to the bundlers, which read it where `--x` is set. In the `initial-value` of `@property` Chrome counts it from the page, and the bundlers from the sheet. The answer is `unfollowed` for both; see "Left out".

## Which file Sass loads

For `'sass-use'` and `'sass-import'`.

1. `sass:math` and the other built-in modules are `outside`. An `@import` with `#{` in its path is `'computed'`: Sass would cut the path at the `#` and load a file the author did not mean.
2. `\` reads as `/`, `?` and `#` end the path, `%61` is decoded.
3. **Beside the file that loads,** by the lookup below. A path that climbs out of the repository is `outside`. Where Sass finds nothing there, a configured Vite or webpack may still take a sheet, as the one the `package.json` of a folder names. When every configured tool takes the same one, that is the answer. Otherwise it is `unfollowed`. webpack asks an alias before it looks for such a sheet.
4. **An alias** of Vite or webpack, then the lookup from there. One that cannot be read stops nothing. One that leads to no file does not end the search: both tools go on to the load paths, past the packages of that name. Neither tool takes a relative address of Sass through an alias, not even with a key such as `./part`. webpack reads `~/a` from the folder of its configuration first, and through an alias only when nothing is there. Vite knows only the alias, so with both tools a file in that folder makes it `unfollowed`. For any other address each of two configured tools goes by its own aliases alone: where they lead it to two files, as when one of them has the alias and the other takes a package of that name, it is `ambiguous`, and a tool that finds nothing does not contradict the other.
5. **A package of the repository,** one `~` or `pkg:` at the start taken off; `~/a` is no package. With `exports`: the first of the conditions `sass`, `style` and `default` in the order of the file, for the path and its spellings with a `_` and an ending; a path it does not list is `unfollowed`, because Vite stops there and webpack goes on. Where no sheet has the name and `exports` leads to a folder, as `./scss/*` does for `@x/kit/scss/carousel`, the tools answer alone, each configured one or else both: Vite takes the sheet that `sass` or `style` of the folder's `package.json` names, then `index`, then `_index`; webpack `sass`, `style` or `main`, then `_index`, then `index`. Two different files are `ambiguous`, and it is `unfollowed` when only one of the tools finds a sheet, when `package.json` names one that is not there, or when a mode of the build leads to another folder. The build tools add the conditions of their mode (`import`, `production`, `development` and the like): where one of them leads to another stylesheet, `ambiguous`. Without `exports`: `sass`, `style`, `main` when it names a stylesheet, then the lookup of `index`; for a path, the lookup in the package's folder. A field that names a sheet which is not there, or one without its ending, is `unfollowed`. Vite reads no `main`: when it takes the index instead, `ambiguous`. A package that has nothing for the address does not end the search: it goes on to the load paths, and a miss there is `unfollowed`.
6. **The load paths** below, in their order. Sass tries them for `./a` and `../a` too. It searches them itself, so its own order holds there under every tool, and no `package.json` of a folder counts. A name a `package.json` declares as a dependency from outside the repository is `unfollowed` even when a load path holds it: Vite and webpack take the dependency first, and what it holds is not seen. A dependency that is the compiler itself (`sass`, `sass-embedded`, `node-sass`) holds no sheets and takes nothing.
7. **`/a`:** from the folder of the nearest Vite or webpack configuration at or above the file. Without one Sass means the root of the disk: `outside`. A Vite configuration that sets `root` or `publicDir` leaves it `unfollowed`, as for CSS.
8. **Nothing found.** `outside` for a declared dependency other than the compiler, for a name after `~` or `pkg:` and for an address with any other scheme (`http:`, Hugo's `hugo:`). `unfollowed` for everything else: a path, `~/a`, a name the compiler's package shares (`sass/utilities`), a name an alias may take, and a bare name no `package.json` declares.

**The lookup at one place `P`:**

- `P` ends in `.scss`, `.sass` or `.css`: `P` and `P` with `_` before its name, nothing else.
- Otherwise the first of these groups that holds a file: `.sass` and `.scss`, each with and without `_`; `.css` with and without `_`; the same two groups for `P/index`.
- `@import` asks at `P`, and again at `P/index`, first for the same names with `.import` before the ending. `@use` and `@forward` do not.
- Two files in one group: `ambiguous`, with both. Sass refuses to compile that.
- Under a Vite configuration the file must also be the one Vite takes, or the answer is `ambiguous` with both; where Vite finds none, it is `unfollowed`. This holds everywhere but on a load path. Vite has an order of its own: `P.scss`, `P.sass`, `P.css`, then `index` in the folder `P` with the same three endings, then `_index` with them, and only then `_P` with them. So `a/_index.scss` beside `_a.scss` leads Vite to the folder and Sass to the partial. `.import` files mean nothing to Vite. In a folder whose `package.json` names a stylesheet in `sass`, `style` or `exports`, Vite takes that one.
- Under a webpack configuration the same holds for a place that webpack hands to Sass: through an alias, in a package and from the root. Beside the sheet Sass looks first, by its own order. webpack asks for `_P` and then for `P`, each with `.sass`, `.scss` and `.css` and then as a folder: the sheet its `package.json` names in `sass`, `style` or `main`, `_index`, `index`. So `_a.css` goes before `a.scss`. An alias for one whole name gets no `_`.
- Without a configuration, a package may be built with either tool. The file must be the one that at least one of the two takes.

A `.sass` file can be a target. It is not read: see "Left out".

**An address one tool refuses.** Runes gives an edge for some addresses a configured tool does not compile: `pkg:` under Vite, and under webpack when the file has a `_`; `~` before a name under Vite; a package under Vite whose `main` alone names the sheet; a path of `exports` that matches only with an ending; `sass/a` on a load path under Vite when `sass` is installed. The edge does no harm. That tool takes no other file, so there is none the edge could hide, and the address may be written for another tool of the repository, such as Sass's own importer for `pkg:`.

**Which `@import` Sass leaves to CSS:** `url(…)`, an address that ends in `.css` or starts with `http://`, `https://` or `//`, and an item with anything after its address (`screen`, `layer(x)`, `#{$m}`). Each item of a list is judged by itself. The keyword counts in lower case only: `@USE "a"` and `@Import "a"` load nothing. In a `.css` file every `@import` is plain CSS, also when Sass loads that file.

**`meta.load-css()` and `meta.load()`** count when `meta` is the name the file gives `sass:meta` (`as m`, or `as *` with no mixin or function of that name in the file) and the address is a plain string, `$url:` included. An address that is computed is `unfollowed`.

### Load paths

| Where | What is read |
|---|---|
| `vite.config.*` | `css.preprocessorOptions.scss.loadPaths` |
| `angular.json`, which may hold comments and a comma after the last entry | `stylePreprocessorOptions.includePaths` in the build options of the project whose `root` holds the sheet, the longest `root` when several do; from the folder of `angular.json` |
| a folder with a `Gemfile` and `app/assets/stylesheets` | that folder, as Rails gives it to Sass |

The nearest folder at or above the sheet that sets any of them decides. JavaScript is read as text and never run, in the forms the alias reader takes: a string, which counts from the folder of the configuration, `path.resolve(__dirname, '…')`, `path.join(__dirname, '…')` and `fileURLToPath(new URL('…', import.meta.url))`. A list with anything else in it is not read, and a name that finds no file under it is `unfollowed`. The same goes for a list the file names a second time, as `dirs.push(…)` does, and for one with `importers` beside it, which Vite asks first. Two configurations in one folder that lead to different files: `ambiguous`.

### Addresses Sass leaves in its output

`url()`, a plain `@import`, `composes … from` and the rest follow the CSS rules above, with one question before them: from which file is a relative address read? Sass moves none of them, so without help it is the sheet that started the compilation. Some tools move some forms back to the file they stand in:

| Form | Vite | Next.js | Angular | webpack without `resolve-url-loader`, Sass alone |
|---|---|---|---|---|
| `'url'`, a custom property included | the file | the file | the file | the starting sheet |
| `'url-nested'` | the file | the file | the starting sheet | the starting sheet |
| `'url-value'` | the file | the place Sass gives the value | the file | the starting sheet |
| `'url-value-nested'` | the file | the place Sass gives the value | the starting sheet | the starting sheet |
| `'style-import-css'` | the file | the starting sheet | a string: the starting sheet; `url()`: the build fails | the starting sheet |
| `'style-import'`, `'style-from'`, `'url-string'` | the starting sheet | the starting sheet | the starting sheet | the starting sheet |

Asked of Vite 8.4.5, Next.js 16 with webpack and with Turbopack, Angular 21, and webpack 5.114.2 with sass-loader. Vite and Angular rewrite the text of a sheet before Sass reads it, each by its own search, so a small difference in the text decides. Next.js goes by Sass's source map: `b: a.$x` counts from the variable under webpack and from the use under Turbopack, `b: a.$x no-repeat` and the result of a function count from the use, and an argument of `@include` counts from the mixin. The older builder of Angular (`@angular-devkit/build-angular:browser`) and webpack with `resolve-url-loader` go by the source map too. An `angular.json` that names no builder counts as the older one.

- **A file whose name does not start with `_`** can be compiled by itself: every form is read from the file. A `<style>` of a component is such a file. One exception: `'url-value'` and `'url-value-nested'` are `unfollowed` under a tool that goes by the source map, because an argument leads it to the folder of the mixin even from the starting sheet.
- **In a partial**, a form is read from the file when every tool of the nearest folder with a configuration of Vite, Next.js, Angular or webpack reads it so by the table. Otherwise it is `unfollowed`. It is `unfollowed` too for a partial that lies under a load path of Vite, or beside such a list that cannot be read: Sass reads a load path itself, and Vite moves nothing back there.
- **An address that does not count from a file at all** is answered in a partial as in any other sheet: `/a.png`, `~/a.png`, `~pkg/a.png`, and a bare name that is a package or an alias. Tools ask the folder of the sheet for some bare names first, so a file of that name beside the partial makes it `unfollowed`: one may stand beside the starting sheet too. No tool moves an address with `~`. A bare name that nothing in the repository holds is `unfollowed` there, unless a `package.json` declares it.

## Which script Tailwind names

For `'style-tool'`, an address that starts with `./` or `../`:

1. The exact file beside the sheet.
2. The name with `.js`, `.json`, `.node` and `.ts`, in that order.
3. For a folder, its `index` with the same four endings. A folder with a `package.json` is `unfollowed`, because that file may name another script.
4. Nothing found: `unfollowed`.

This is the order of Tailwind's command and of its PostCSS plugin. Its Vite plugin asks Vite first, with `.mjs`, `.js`, `.mts`, `.ts`, `.jsx`, `.tsx` and `.json`. Where that gives another file, as beside `tw.js` and `tw.mjs` for `./tw`, the answer is `ambiguous`; a file that only Vite finds is `unfollowed`.

Any other name is a package: one of the repository is bound as a TypeScript import binds it, and the rest are `outside`.

## Styles inside Vue and Svelte components

`embeddedViews(path, content)` returns a view for each piece of a component that Runes can read: first the script view that `sfcScriptView` gives, when there is one, then one view for each `<style>` element, in order. Each is `{ language, parsePath, content }`, every character outside the piece a space and every line end kept, so lines are the component's own. A page has views too: [HTML](html.md) says which. For any other file the list is empty.

```js
for (const view of embeddedViews('src/Card.vue', text)) {
  await host.withParsedFile(view.parsePath, view.content, (tree) =>
    extractorForLanguage(view.language).uses({ path: 'src/Card.vue', content: view.content, tree, language: view.language, newParser: host.newParser }));
}
```

- A `<style>` with no `lang`, or with `css` or `postcss`, is CSS. `lang="scss"` is SCSS. Any other `lang` gives no view.
- Each element is a sheet of its own, so an `@import` in the second block does not come after the rules of the first.
- `<style src="./a.scss">` with nothing inside gives a CSS view that holds `@import "./a.scss";` on the same line. A `src` names its file in full. One without the ending of a stylesheet (`./a`, a folder) gives no view, because Vite finds no file for it. Only `./` and `../` count, as for a script.
- A `<style>` in an HTML comment, in the body of a `<script>` or inside the `<template>` of a Vue component gives no view. The components are read as the compilers of Vue and Svelte read them: text in a string of an expression, in an attribute, in a template of another language or in a custom block starts no element and hides no style after it.
- A style is the component's own only where no element and no Svelte block is open around it, so one in `<svelte:head>`, in a `<div>` or in a custom block of Vue gives no view. Neither does a tag or a `lang` written otherwise than in the lines above (`<Style>`, `lang="SCSS"`), a style nobody closed, a Svelte style with a `type` other than `text/css`, or a `src` beside a `lang` Runes does not read or beside a body. Some tools load a file there all the same: Vue takes the `src` and leaves the body out, and `vitePreprocess` of Svelte loads the imports of a style inside an element.

`sfcScriptView` keeps its name, its answer and its promise. It returns one language, so it could not carry the styles.

## Known limits

In each of these places an edge can be wrong, or reading costs more than it looks.

| Where | What happens | What you can do |
|---|---|---|
| an alias that cannot be read, such as a regular expression | it may take an address that Runes finds beside the sheet or in a package, and Runes keeps that file | write the alias as a plain name and path |
| `postcss-import` with a `resolve` of its own | it may take any address elsewhere. Runes keeps the file beside the sheet and the package | check an edge of such a project against what `resolve` returns |
| a package built with esbuild, postcss-import or Tailwind | esbuild reads `main` and never `style`, postcss-import reads no `exports`, and Tailwind takes `index.css` before `main`. Runes follows Vite and webpack | name the file in the address, `pkg/dist/a.css` |
| a `#` import under esbuild | esbuild takes no condition `style`, where Runes does | give the entry a `default` that names the same file |
| webpack 5.114 in a TypeScript project | it applies the `paths` of a tsconfig by itself, before the packages. Runes reads no `paths` beside a webpack configuration | write the alias in `resolve.alias` of webpack too |
| a `;` that is missing, as in `top: 0 background: url(a.png)` | a browser drops the whole declaration and the build tools refuse the sheet. Runes still gives the edge to `a.png` | add the `;` |
| a partial found on a load path, which loads a file outside that folder | Vite moves nothing back there either, and Runes does not see how a partial was reached | write that address through an alias or a package |
| `url(ui/a.png)` in a partial under webpack, with a folder `ui` beside the starting sheet | webpack reads that folder before the package `ui`. Runes sees only a folder beside the partial | write `~ui/a.png` |
| a file without a `_` that a sheet of another folder loads | where the table of "Addresses Sass leaves in its output" says "the starting sheet", the tool reads the address from that other folder. Runes does not look for such a sheet, so the edge is wrong if a file of that name stands in both places | write the address through an alias or a package |
| Sass syntax in a `.css` file | the CSS grammar reads it without an error, so a tree without errors does not prove a file is CSS | ask the tool that compiles the file |
| a large `.css` file | Node compiles the CSS reader the first time a large file comes: a file of 1 MiB took the process about 700 MB higher at its peak on Node 24 on Linux, and most of it came back afterwards. Kotlin takes about 500 MB and C++ about 430 MB the same way | cap the size of the files you parse, or run Node with `--liftoff-only`, where the CSS peak was under 40 MB |

The wrong edge of a file without a `_` is rare, and silence would hide every image of a project without Vite, Next.js or Angular. Seven open projects (Bootstrap, USWDS, Jellyfin, Mastodon, Nextcloud, Gutenberg, Element Plus) hold 1352 files without a `_`. Another folder loads 638 of them, those 638 give 6 such edges, and in none do both places hold the file.

## Left out

| What | Why |
|---|---|
| `.sass`, the indented syntax | the one grammar there is fails on 167 of 274 real files, and shows a `@use` in a commented-out block as real, with no error |
| edges from names: `ns.$x`, `@include m`, `@extend .a`, `var(--x)`, a class | `@use` already gives the edge to the loaded file, and a name could only move it past a `@forward`. A bare name, a class and a custom property do not say which file they come from |
| a relative address in a custom property | an edge would need every `var()` of the repository: three kinds of keys, and a consumer that reads every stylesheet before it answers for one. A consumer that reads only a part of them would get a wrong edge. 14 public projects hold about 100 such addresses, 86 of them in pdf.js |
| `.pcss`, `.postcss` and `.sss` | their syntax depends on PostCSS plugins in a configuration Runes does not read, or on indentation, and no such file was measured. They can be targets |
| load paths in `webpack.config.*` and `next.config.*` | 15 public projects hold 31 webpack and 17 Next.js configurations, and none writes such a path out. GitLab computes its own. A missing name is `unfollowed` |
| load paths of Parcel (`.sassrc`), Jekyll, Hugo, esbuild plugins, `SASS_PATH`, `--load-path` in a script and importers written in JavaScript | each is a format of its own for few addresses. Bulma's 71 `sass/…` addresses come from `--load-path=..` in a script of `docs/package.json`, and stay `unfollowed` although Bulma declares `sass`. Gutenberg, Carbon and Nextcloud set paths this way too. A missing name is `unfollowed`, so nothing wrong is said |
| a keyword or a module reached another way: `@\69mport`, `@us\65`, `sass:meta` forwarded by another file, `meta.apply()` | none of the projects read for this page writes them. They give no use |
| styles in Astro files, in templates of JavaScript (``css`…` ``) and in `styles` of an Angular component | Runes has no view of the first, and the others are strings of a script |
| tsconfig `paths` in a Sass load | Angular's way of it was read and not run. Such a name is `unfollowed` |
| `additionalData` and `prependData` | the text belongs to the starting file, which the stylesheet does not name |
| `styles` in Angular, `style` and `sass` of `package.json` as a use | these are uses of other languages. `styleUrl` of Angular, `<link>` and `style=""` are in [HTML](html.md) |
| an alias whose key ends in `/` (`'@/'` of Vite) | the alias reader refuses it, for TypeScript too. Such an address is `unfollowed` |
| `font-palette: --p from "a.css"` (Lightning CSS), `@icss-import` (css-loader) | one tool alone reads each, and none of the projects read for this page writes them |
| `@config` and `@plugin` through an alias of Vite | only Tailwind's Vite plugin reads it. Such a name counts as a package: `outside` |
| `@import` that only webpack or Tailwind takes: after a rule, in `@media` | the browser drops it, and the tools disagree |
