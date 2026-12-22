# Stylesheets: CSS and SCSS

**(not built yet: the whole page.)** Runes 1.2.0 answers `null` for `.css` and `.scss`, reads no use from them, and gives an edge to a stylesheet only from TypeScript, JavaScript, Vue and Svelte code.

What Runes reads in a `.css` and a `.scss` file, which file each address leads to, and what a consumer does to get it. Where the browser and the build tools agree on a file, Runes gives an edge. Where they disagree, it gives none and says so.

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
- **CSS** is `dir: "css"`, `generate: true` and one patch, `patches/tree-sitter-scss-css-entry.patch`. The patch adds the folder `css/` with the second entry, and one line to `grammar.js` so that `.b&`, `&&` and `b:hover&` are read.

The recipe needs no change for either. The two grammars have the same node names, so one rule can ask about both languages.

**`//` in a `.css` file is not a comment.** The grammar shows an `inline_comment` node, and the browser reads the start of a rule that swallows what follows. So `commentTypes` of CSS leaves `inline_comment` out, and every such node in a `.css` file marks a mistake of the author. The CSS entry also accepts Sass syntax without an error: a tree without errors does not prove that a file is CSS.

## What is a use

The line of a use is the line its address starts on. For `from v` it is the line of `from`.

| Written | In | `callForm` |
|---|---|---|
| `@import "a.css"`, `@import url(a.css)`, `@import src("a.css")`, with any layer, scope, condition or media after it | CSS; in SCSS the forms Sass leaves in its output | `'style-import'` |
| `@reference "a.css"` (Tailwind) | both | `'style-import'` |
| `composes: x from "a.css"`, each `from` of a list | both | `'style-from'` |
| `@value a from "a.css"`, and `from v` after `@value v: "a.css"` | both | `'style-from'` |
| `:import("a.css") { }` | both | `'style-from'` |
| `var(--x from "a.css")` | both | `'style-from'` |
| `url(a.png)`, `src("a.png")`, a bare string in `image-set()`, in the value of any property, of `@font-face` or of another block | both | `'url'` |
| the same in a custom property, `--x: url(a.png)`, when the path is relative | both | `'property-url'` |
| `@config "a.js"`, `@plugin "a"` (Tailwind) | both | `'style-tool'` |
| `@use`, `@forward`, `meta.load-css()`, `meta.load()` | SCSS | `'sass-use'` |
| `@import "a"`, each item of the list Sass loads itself | SCSS | `'sass-import'` |
| any of these with a variable, `#{…}` or a calculation in the address | SCSS | `'computed'` |

The hint is `{ kind: 'path', specifier, callForm }`, one candidate, with the dependency kind `'import'`. `specifier` is the address with its escapes read and nothing else changed: `../base/\61 .css` gives `../base/a.css`, and `?v=1`, `#x` and `%20` stay in it. A `'computed'` hint carries the address as it is written and is always `unfollowed`.

**No use at all:**

- an empty address, `url(#id)`, `?x=1` alone, and `data:` (the content is in the address);
- `from global`, `composes` without `from`, `@value p: "a.css"` that no `from p` reads;
- an address in a string (`content: "url(a.png)"`), in a selector, in a comment (a source map included), in the condition of `@supports` or `@container`, in `@namespace` and in `@-moz-document`;
- a broken `url()`: with a space inside, a comment inside, or `var()` inside;
- `@source`, `@import … source("…")`, `@tailwind`, `@apply`: a pattern or a name, not a file;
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
| `@import` with no `;` and something after it (the grammar adds a `MISSING` node) | that `@import` |

`@theme`, `@tailwind`, `@source`, `@value` and any other rule a browser does not know do not count. webpack and Tailwind take some imports of this table that a browser does not; Runes gives none.

A `.scss` file has other rules, because Sass writes the CSS anew. Runes takes a load wherever the tree shows it, under an `ERROR` node too, since one missing `}` makes the whole file one error and a misplaced `@use` does not compile anyway. A plain CSS `@import` counts at the top level of the sheet, whatever stands before it.

## Which file a stylesheet address names

For `'style-import'` and `'style-from'`. The first step that answers ends the search. A file is found only under the exact case of its name.

1. **Outside.** A scheme (`https:`, any other) or `//` at the start: `outside`. A scheme before a relative path (`data-url:./a.png`, a pipeline of Parcel): `unfollowed`. `npm:` is taken off and the rest goes to step 7.
2. **The name.** `?` and `#` end it, except a `#` at the start, which step 6 reads. `%20` is a space. A `%` without two hex digits stays as written. A pattern (`*`) is `unfollowed`.
3. **Beside the sheet.** `./a.css`, `../a.css` and a bare `a.css` are joined to the sheet's folder: that very file, then the name with `.css` added. A path that climbs out of the repository is `outside`.
   - A bare name without an ending (`@import "ui"`, `@reference "ui"`) that is also a package: Tailwind takes the package and the others the file. A package of the repository makes it `ambiguous`, a declared dependency `unfollowed`. `tailwindcss` is always the package. `'style-from'` has no such exception.
4. **A folder.** Its `index.css`. When the folder's `package.json` names another stylesheet in `style` or `main`: `ambiguous`.
5. **`/a.css` and `~/a.css`.** From the folder of the nearest `package.json`. An alias that takes `~/a.css` goes first. When `public/a.css` is there too: `ambiguous`. Only in `public/`: that file, when the package has a Vite configuration. A Vite configuration that sets `root` or `publicDir` leaves the address `unfollowed`, and so does a missing `package.json`.
6. **An alias,** asked with the address as written: Vite's and webpack's, from the nearest folder that has a configuration of either. Babel's do not apply to stylesheets. tsconfig `paths` apply only where neither tool has a configuration at or above the sheet. `#a.css` reads the `imports` of the nearest `package.json`, with the conditions `style` and `default`. An alias that cannot be read stops nothing: the search goes on, and only a miss at the end is `unfollowed` because of it.
7. **A package of the repository,** bound by the rules TypeScript imports have, one `~` at the start taken off. With `exports`: the first of the conditions `style` and `default` in the order of the file, and a path it does not list is `unfollowed`. Without: `style`, then `main` when it names a stylesheet, then `index.css`; for a path, the file, the file with `.css`, the folder's `index.css`. A field `css` that names another file than `style`: `ambiguous`, because only webpack reads it.
8. **Nothing found.** `unfollowed` for a path, for an alias that cannot be read, for a bare name that ends in `.css` and has no `/`, and for any bare name under a PostCSS configuration (`postcss.config.*`, `.postcssrc*`, `postcss` in `package.json`) that gives `postcss-import` a `path` or a `resolve`. Any other bare name is a package: `outside`.

A `_` is never added to a CSS name. That is Sass's habit.

## Which file an asset address names

For `'url'`. Steps 1 and 2 as above, then:

1. The exact file beside the sheet, with or without `./`. No ending is added and a folder is never a target.
2. `/a.png`, `~/a.png`: step 5 above.
3. An alias, then a package of the repository: steps 6 and 7 above, for the exact file.
4. Nothing found: `outside` when the first name is a declared dependency, else `unfollowed`.

The target needs no grammar: any file the `FileView` lists can be one.

**A relative address in a custom property** (`'property-url'`) names one file to the browser, which reads it where `var(--x)` stands, and another to the bundlers, which read it where `--x` is set. Both are the same file when every use stands in the folder of the declaration. So there is an edge only when every `var(--x)` the symbol table holds is in that folder and none of them sets another custom property. Otherwise, and when the table holds no key of the sheet, the answer is `unfollowed`. A use in a script or in markup is not seen.

## Which file Sass loads

For `'sass-use'` and `'sass-import'`.

1. `sass:math` and the other built-in modules are `outside`. An `@import` with `#{` in its path is `'computed'`: Sass would cut the path at the `#` and load a file the author did not mean.
2. `\` reads as `/`, `?` and `#` end the path, `%61` is decoded.
3. **Beside the file that loads,** by the lookup below. A path that climbs out of the repository is `outside`.
4. **An alias** of Vite or webpack, then the lookup from there. One that cannot be read stops nothing.
5. **A package of the repository,** one `~` or `pkg:` at the start taken off; `~/a` is no package. With `exports`: the first of the conditions `sass`, `style` and `default` in the order of the file, for the path and its spellings with an ending and a `_`; a path it does not list is `unfollowed`. Without: `sass`, `style`, `main` when it names a stylesheet, then the lookup of `index`; for a path, the lookup in the package's folder.
6. **The load paths** below, in their order. Sass tries them for `./a` and `../a` too.
7. **`/a`:** from the folder of the nearest `package.json` when a Vite or webpack configuration stands at or above the file. Without one Sass means the root of the disk: `outside`.
8. **Nothing found.** `outside` for a declared dependency, for a name after `~` or `pkg:` and for `http:`. `unfollowed` for everything else: a path, `~/a`, and a bare name no `package.json` declares.

**The lookup at one place `P`:**

- `P` ends in `.scss`, `.sass` or `.css`: `P` and `P` with `_` before its name, nothing else.
- Otherwise the first of these groups that holds a file: `.sass` and `.scss`, each with and without `_`; `.css` with and without `_`; the same two groups for `P/index`.
- `@import` asks first for the same names with `.import` before the ending. `@use` and `@forward` do not.
- Two files in one group: `ambiguous`, with both. Sass refuses to compile that.
- Under a Vite configuration two more layouts are `ambiguous`, because Vite takes the other file: `_a.scss` beside `a.css`, and `_a.import.scss` beside `_a.scss` or `a.scss`.

A `.sass` file can be a target. It is not read: see "Left out".

**Which `@import` Sass leaves to CSS:** `url(…)`, an address that ends in `.css` or starts with `http://`, `https://` or `//`, and an item with anything after its address (`screen`, `layer(x)`, `#{$m}`). Each item of a list is judged by itself. The keyword counts in lower case only: `@USE "a"` and `@Import "a"` load nothing. In a `.css` file every `@import` is plain CSS, also when Sass loads that file.

**`meta.load-css()` and `meta.load()`** count when `meta` is the name the file gives `sass:meta` (`as m`, or `as *` with no mixin of that name in the file) and the address is a plain string, `$url:` included. An address that is computed is `unfollowed`.

### Load paths

| Where | What is read |
|---|---|
| `vite.config.*` | `css.preprocessorOptions.scss.loadPaths` |
| `webpack.config.*` | `loadPaths` in the `sassOptions` of `sass-loader` |
| `next.config.*` | `sassOptions.loadPaths` |
| `angular.json` | `stylePreprocessorOptions.includePaths` in the options of a project's build, from the folder of `angular.json` |
| a folder with a `Gemfile` and `app/assets/stylesheets` | that folder, as Rails gives it to Sass |

The nearest folder at or above the sheet that sets any of them decides. JavaScript is read as text and never run, in the forms the alias reader takes: a string, which counts from the folder of the configuration, `path.resolve(__dirname, '…')`, `path.join(__dirname, '…')` and `fileURLToPath(new URL('…', import.meta.url))`. A list with anything else in it is not read, and a name that finds no file under it is `unfollowed`. Two configurations in one folder that lead to different files: `ambiguous`.

### Addresses Sass leaves in its output

`url()`, a plain `@import`, `composes … from` and the rest follow the CSS rules above, with one question before them: from which file is a relative address read? Vite, Next.js and Angular read it from the file it stands in. webpack without `resolve-url-loader`, and Sass alone, read it from the sheet that started the compilation.

- The nearest configuration at or above the sheet, among those of Vite, Next.js, Angular and webpack, is one of the first three: from the file it stands in.
- Otherwise, a file whose name does not start with `_`: from the file, which Sass can compile by itself.
- Otherwise, a partial: `unfollowed`.

**Known limit.** When a sheet of another folder loads a file without a `_`, webpack reads its addresses from that folder. Runes does not look for such a sheet, so the edge is wrong if a file of that name stands in both places.

## Which script Tailwind names

For `'style-tool'`. `./p` and `../p` are the exact file beside the sheet, then the name with `.js`, `.json`, `.node` and `.ts`, in that order; nothing found is `unfollowed`. Any other name is a package: one of the repository is bound as a TypeScript import binds it, and the rest are `outside`.

## Styles inside Vue and Svelte components

`embeddedViews(path, content)` returns a view for each piece of a component that Runes can read: first the script view that `sfcScriptView` gives, when there is one, then one view for each `<style>` element, in order. Each is `{ language, parsePath, content }`, every character outside the piece a space and every line end kept, so lines are the component's own. For any other file the list is empty.

```js
for (const view of embeddedViews('src/Card.vue', text)) {
  await host.withParsedFile(view.parsePath, view.content, (tree) =>
    extractorForLanguage(view.language).uses({ path: 'src/Card.vue', content: view.content, tree, language: view.language, newParser: host.newParser }));
}
```

- A `<style>` with no `lang`, or with `css` or `postcss`, is CSS. `lang="scss"` is SCSS. Any other `lang` gives no view.
- Each element is a sheet of its own, so an `@import` in the second block does not come after the rules of the first.
- `<style src="./a.scss">` with nothing inside gives a CSS view that holds `@import "./a.scss";` on the same line: a `src` names its file in full. Only `./` and `../` count, as for a script.
- A `<style>` in an HTML comment gives no view.

`sfcScriptView` keeps its name, its answer and its promise. It returns one language, so it could not carry the styles.

## What a consumer does

| To get | Do |
|---|---|
| any CSS or SCSS | ship `css` and `scss` with the grammars. **A consumer that names its grammars one by one and parses every file that has an extractor fails on the first stylesheet until it does.** `buildGrammars` without `only`, or with the ids of `LANGUAGES`, takes them by itself |
| edges from a stylesheet | parse it as any language; nothing else to call |
| edges from an address in a custom property | give the symbol table the declared keys of every stylesheet, and resolve after all of them are read, as for C# or Rust. Without them such an address is `unfollowed` |
| edges from the styles of a component | read `embeddedViews` in place of `sfcScriptView` |

The keys of both languages share one namespace. For each file they are `style-var:<name>` for a `var()` in a property, `style-var-in-var:<name>` for one in a custom property, and `style-var-url:<address>`, a tab and `<name>` for a relative address in a custom property. A consumer keeps them whole.

## Left out

| What | Why |
|---|---|
| `.sass`, the indented syntax | the one grammar there is fails on 167 of 274 real files, and shows a `@use` in a commented-out block as real, with no error |
| edges from names: `ns.$x`, `@include m`, `@extend .a`, `var(--x)`, a class | `@use` already gives the edge to the loaded file, and a name could only move it past a `@forward`. A bare name, a class and a custom property do not say which file they come from |
| `.pcss` and `.postcss` | their syntax depends on PostCSS plugins in a configuration Runes does not read, and no such file was measured. They can be targets |
| load paths of Parcel (`.sassrc`), Jekyll, Hugo, esbuild plugins, `SASS_PATH` and `--load-path` in a script | the research met no project that sets one there. Bulma counts 71 addresses from the root of its repository, and the research does not say which setting does that. A missing name is `unfollowed`, so nothing wrong is said |
| tsconfig `paths` in a Sass load | the research read how Angular does it and did not run it. Such a name is `unfollowed` |
| `additionalData` and `prependData` | the text belongs to the starting file, which the stylesheet does not name |
| `styleUrl` and `styles` in Angular, `<link>` and `style=""` in HTML, `style` and `sass` of `package.json` as a use | these are uses of other languages. TypeScript would change its answers for every Angular project, and HTML has no reader |
| an alias whose key ends in `/` (`'@/'` of Vite) | the alias reader refuses it today, for TypeScript too. Reading it changes TypeScript's edges, so it is a change of its own. Until then such an address is `unfollowed` |
| `@import` that only webpack or Tailwind takes: after a rule, in `@media` | the browser drops it, and the tools disagree |
