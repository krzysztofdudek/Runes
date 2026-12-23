# HTML

Runes reads in `.html` and `.htm` files what their elements load, what their scripts and styles use, and what templates of other tools pull in. Runes gives an edge where the browser loads a file and the page itself says which one. Where only the server or another tool knows, it says that it does not know. Runes 1.2.0 answered `null` for `.html`. Its code readers already gave an edge to a page that an `import` or a PHP `include` names.

This page says what a consumer does to get the edges, what counts, which file each address leads to, and where the answer can be wrong. The counts on it come from 24 public projects: 12 088 pages in 18 of them and 1801 files in the other six, nearly all of them templates (Django, Wagtail, hugoDocs, GitBucket, Spring Petclinic, Angular Components).

## What a consumer does

| To get | Do |
|---|---|
| a tree of a page | ship `html` with the grammars. **A consumer that names its grammars one by one and parses every file that has an extractor fails on the first page until it does** |
| what a page loads | parse it as any language |
| what its scripts and styles use | read `embeddedViews` as well, each view with the grammar its `language` names, `javascript` or `css`. Add the uses of all views to those of the page: one path has uses in up to three languages, and several views in one |

```js
const pieces = [{ language: 'html', parsePath: 'app/index.html', content: text }, ...embeddedViews('app/index.html', text)];
for (const { language, parsePath, content } of pieces) {
  uses.push(...await host.withParsedFile(parsePath, content, (tree) =>
    extractorForLanguage(language).uses({ path: 'app/index.html', content, tree, language, newParser: host.newParser })));
}
```

`parsePath` is for the parser alone. The extractor and the resolver get the path of the page. No use comes twice: the tree of the page gives what attributes such as `src` and `href` name, and the views give what the text of scripts, styles and `style` attributes names. A rule that reads trees sees `a{…}` around each `style` attribute in its view, which nobody wrote.

A page declares no keys, so nothing has to be read before it. A consumer that wraps the function of `makeResolvePathToFile` passes `callForm` on. The resolver reads the text of the page through the `FileView`, for `<base>` and the import map.

**Cost,** measured on one core. The 7704 pages of WebGL (25 MB) take 2.1 s as HTML and 5.0 s more for their 10 017 views; the 1694 pages of three.js (15 MB) take 2.7 s and 1.9 s. A page of 1 MB takes 0.3 s. Each view is as long as the page, so the time grows with the number of views times the size, some 0.15 s for each MB of views. A page of 1 MB with 10 scripts took 1 s, with 50 scripts 7 s, with 200 scripts 39 s. A consumer that reads pages it does not know adds up the length of the views before it parses them and stops at a limit, and passes `progressCallback` with a budget. It lets go of each view once it is read: the list of 5000 views of a 1 MB page is small when it comes, and each view takes its full 1 MB once a parser has read it.

## What is a use

The line of a use is the line its address starts on, so each address of a `srcset` has its own, but for one that a template fills in. When an attribute stands twice, the first counts.

| Element | Attribute | Counts when |
|---|---|---|
| `script` | `src` | the script runs: no `type`, an empty one, a JavaScript type or `module`, the last without white space at its ends. A `type` of white space alone is a type and no JavaScript one. Without a `type`, an old `language` decides, taken as written: `JavaScript1.5` runs, `vbscript` does not |
| `link` | `href`, `imagesrcset` | `rel` holds `stylesheet`, `icon`, `apple-touch-icon`, `apple-touch-icon-precomposed`, `apple-touch-startup-image`, `mask-icon`, `manifest`, `modulepreload`, `preload` or `prefetch`. A stylesheet with a `type` other than `text/css` does not count; what follows a `;` in the type does not matter. `imagesrcset` counts with `preload` alone |
| `img` | `src`, `srcset` | always |
| `source` | `srcset`; `src` | always; `src` not inside `picture` |
| `video`, `audio`, `track`, `embed`, `iframe`, `frame` | `src`; `poster` of `video` | always, but `src` of an `iframe` that has a `srcdoc`: the browser does not load it |
| `object` | `data` | always |
| `input` | `src` | `type="image"` |
| `use`, `image`, `feImage` inside `svg` | `href`, else `xlink:href` | always |
| `meta` | `content` | `property` or `name` is `og:image`, `og:video` or `og:audio`, each also with `:url` or `:secure_url`; `twitter:image`; `msapplication-TileImage`, `msapplication-config` or one of the `msapplication-…logo` names. `msapplication-config` with `none` names no file |

Content of `<noscript>` and `<template>` counts: the page needs those files to work. `<script nomodule src>` counts too: a browser of today does not load it, but the page names a file of the project for older ones.

**Inside `svg` and `math`** only `use`, `image` and `feImage` of `svg` count. Out of `video`, `audio`, `source`, `track`, `link`, `iframe`, `object`, `input` and `script` a browser makes elements of that other language there, and they load nothing. `foreignObject`, `desc` and `title` of `svg`, `mi`, `mo`, `mn`, `ms` and `mtext` of `math`, and an `annotation-xml` with the `encoding` `text/html` or `application/xhtml+xml` hold HTML again. `img`, `embed`, `div`, `p` and the other elements of the list in HTML 13.2.6.5 end the `svg` or `math` they stand in, so they and what follows count as in HTML.

The hint is `{ kind: 'path', specifier, callForm }`, one candidate, with the dependency kind `'import'`. `specifier` is the address with its character references read (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&nbsp;` and the numeric ones) and the white space at its ends taken off. As in a browser, `&amp`, `&lt`, `&gt`, `&quot` and `&nbsp` count without their `;` too, unless `=`, a letter or a digit follows, so `?a=1&lt=2` keeps its `&lt`; `&AMP`, `&LT`, `&GT` and `&QUOT` in capitals read the same. Any other named reference stays as written, and the address that holds one before its `?` or `#` (`a&copy;b.png`, `b&num;/../x.png`) is `unfollowed`: a browser reads another name, so the written one could lead to a wrong file. Without its `;` it is a part of the name, as in `R&D.png`.

| `callForm` | For |
|---|---|
| `'page'` | an address read from the folder of the page |
| `'page-base'` | an address that stands after a `<base href>` |
| `'page-module'` | `src` of `<script type="module">`, when no `<base href>` stands before it |
| `'computed'` | an address or a tag of another tool, and an address with a named reference Runes does not read. Always `unfollowed` |

The scripts and styles written inside a page give their uses through `embeddedViews`, below.

**No use at all:**

- **Links to click and other places a page leads to:** `<a href>`, `<area href>`, `<form action>`, `formaction`, `ping`, `cite`, `<meta http-equiv="refresh">`, speculation rules, and `link` with `canonical`, `next`, `prev`, `alternate`, `author`, `help`, `license` or `search`. The page works without them.
- `link` with `preconnect` or `dns-prefetch`, with an unknown `rel`, or with none: nothing is loaded.
- An empty address, `#x` and `?x` alone, which mean the page itself; `data:`, `blob:`, `about:` and `javascript:`, which name no file.
- Text, comments (conditional ones too), the content of `<textarea>`, `<title>` and `<iframe>`, also after `<iframe />`, because `/>` closes no element of HTML, and scripts that do not run (`text/template`, `text/babel`, `application/json`).
- `data-src`, `on…` attributes, attributes of custom elements: a script gives them their meaning.
- Names: a class, an `id`, a custom element. The page does not say which file they come from.

`<base href>` and an import map are settings of the page and not uses.

## Which file an address names

The first step that answers ends the search. A file is found only under the exact case of its name, no ending is added, and a folder is never a target. The target needs no grammar: any file the `FileView` lists can be one.

1. **Outside.** A scheme (`https:`, `C:`) or `//` at the start.
2. **The name.** Tabs and line ends go away, and so does every other control character at the ends. `\` reads as `/`, `#` and `?` end the name. After that `%XX` is decoded as UTF-8: `%20` is a space, `%23` a `#` of the name. A `%` that starts no valid code stays as written. Codes that are no UTF-8, or that stand for `/`, `\` or NUL, leave the address `unfollowed`: a browser takes `b%2Fc` for one name, not for a folder and a file.
3. **From the page,** for `'page'` and `'page-module'`: `x.png`, `./x.png` and `../x.png` alike, joined to the folder of the page. A path that climbs out of the repository is `outside`, and so is one through `node_modules/` that the repository does not hold. In a page of Vite's public folder a `..` stops at the start of the site, as in a browser, unless the configuration sets a `base`: then the address is `unfollowed`. In a page Vite builds, an address that climbs above `root` is `ambiguous` when the site holds such a file too: Vite's build takes the one outside and its server the one inside.
4. **From the start of the site,** `/x.png`. In a Vite project the public folder, then the root of the project; `/node_modules/…` that the repository does not hold is `outside`. Anywhere else `unfollowed`: only the server knows. The same holds for a page outside Vite's `root`, because Vite serves and builds no such page and another server may take another folder. A page of the public folder is copied as it stands, so its `/x.png` is looked for in the public folder alone. An alias whose key starts with `/`, such as `/src`, goes after the public folder and before the root. A module script takes the file of the alias. For any other element the answer is `ambiguous` when the root holds the file too: a stylesheet takes the one of the alias, and an image does so on Vite's server and not in its build. A key that cannot be read leaves `unfollowed` the addresses it could match, and no others: a pattern that begins with plain characters matches those that hold them, after a `^` at the start of the address (`/^part/`, `/^~/`) and without one anywhere in it (`/part/`, `/~@ibm\/plex\/(.*)/`), and a pattern without such a start or with a second branch (`/(a)/`, `/^a|b/`), `new RegExp(…)`, a computed key and an alias written so that its keys are not seen match every address. An address without the `/` is asked of the aliases as it is written and as the path Vite's server is asked for it (`/app/part/a.js`), and is `unfollowed` when either leads elsewhere. An address is `unfollowed` too when its `..` climbs above the start, as in `/../x.png`: a browser stays at the start, and Vite's build leaves the root.
5. **After `<base href>`,** for `'page-base'`. The first `<base>` with an `href` counts, one inside `<template>` or `<noscript>` does not. A base with a sign of another tool leaves the address `unfollowed`. An outside base makes the address `outside`. A base that starts with `/` sends it to step 4, and leaves it `unfollowed` when the configuration of Vite sets a `base` other than `/`, `./` or an empty one: the site then starts below that path. A relative base is joined to the folder of the page, and the address to that. Bundlers pass over `<base>`: when step 3 finds another file than the base does, the answer is `ambiguous` with both. When only step 3 finds one, it is `unfollowed`. That is what the `<base href="/">` of an Angular application gives without Vite.
6. **A module script in a Vite project,** for `'page-module'` that steps 3 and 4 did not find: what Vite takes for the path. For `t.js` that is `t.ts` or `t.tsx`, then the name with one of `.mjs`, `.js`, `.mts`, `.ts`, `.jsx`, `.tsx` and `.json`, then the folder of that name, by its `package.json` or its `index`. So `/src/main` finds `src/main.ts`. When two files fit, the answer is `unfollowed`, because `resolve.extensions` sets their order. A file of types is taken only under its whole name, and nothing of a tsconfig counts (`rootDirs`, `moduleSuffixes`): Vite does not read it. A page outside Vite's `root` and one of the public folder get no endings. The aliases are asked here as for any address without `./` (step 4): one that takes it elsewhere leaves it `unfollowed`.
7. **Nothing found:** `unfollowed`.

**A Vite project** is the nearest folder at or above the page that holds a `vite.config.*`, or a `package.json` that names `vite` among its dependencies. The second is what `npm create vite` makes without a framework. The root is that folder and the public folder its `public/`, or what `root` and `publicDir` of the configuration say. They are read in these forms, with the reader of the aliases: a plain string, where `root` counts from the folder of the configuration and `publicDir` from the root; `path.resolve(__dirname, '…')`, `path.join(__dirname, '…')`, `fileURLToPath(new URL('…', import.meta.url))` and `__dirname` alone, which count from the folder of the configuration. Both count only as keys of the configuration object itself: `root` under `test` belongs to Vitest, and one handed to a plugin or to a `build()` in the same file is another build. When either is written another way, step 4 answers `unfollowed`. Another way is also a value set after the object is written (`config.root = …`, `config.root ??= …`, `Object.assign`), and one that the `config` hook of a plugin written in the same file returns.


## Scripts and styles inside a page

`embeddedViews(path, content)` gives, for a page, one view for each piece in the order of the page:

| Piece | View |
|---|---|
| a `<script>` that runs and has no `src` | JavaScript |
| a `<style>` with no `type` or with `text/css` | CSS |
| all `style="…"` attributes together, when one of them holds `url(`, `src(` or `image-set(` | CSS, last in the list: each value, its references read, in a rule of its own at its own place |

The page itself is not in the list. A consumer parses it as HTML, like any other file, and the views beside it. `sfcScriptView` still answers `null` for a page.

**What gives a view:**

- **A script** runs by the rules of the table "What is a use". Further, `nomodule` keeps a classic script from running, and so do `for` and `event` unless they name `window` and `onload`. A `src` without a value counts as a `src`. A `type` with a character reference in it is not read, so that script gives no view. A script whose end tag is missing, or cut off by the end of the file, does not run.
- **A style** counts whatever its `media` says, `not all` too, and to the end of the file when nobody closed it. A `type` with white space or a `;` in it is another type.
- **Inside `<template>` and `<noscript>`** a style gives its view and a `style` attribute counts, as an image there does. A script there gives none and a `<base>` there is no base, because neither works as the page stands.
- **Inside `svg`** a script and a style count when their text holds no `<` and no `&`, or is one `<![CDATA[…]]>`. Anything else, `a < b` and `//<![CDATA[` too, gives no view: a browser reads that text as markup. A script with an `href` gives none. Inside `math` nothing counts, but for the places that hold HTML again.
- **Inside a comment or the braces of a template of another tool** nothing gives a view, and a `style` attribute written there is passed over.

**The `style` attributes.** A value is left out alone, and the others keep theirs, when it could reach into the next one or when its text is not certain: a string, a comment, a parenthesis or a bracket that does not end inside it, a stray `}` or `*/`, any other `{`, an `@` outside `url(…)`, a `\` outside a string, or a named reference Runes does not read. Comments and braces of a template between the values read as spaces, so `width:{{w}}px; background:url(x.png)` gives `x.png`. In a string or in parentheses they leave the value out, because `url({{dir}}x.png)` names another file than `x.png`. A use keeps its line. Its column can move to the left by the length of a reference before it on the same line, as after `url(a?b&amp;c)`.

The uses of a view carry the path of the page, so the resolver knows that a page wrote them, and three things change:

- **An address in a style** follows [stylesheets](stylesheets.md) from the folder of the page. One that starts with `/` follows step 4 above. In a page of the public folder all follow steps 3 and 4.
- **A page with a `<base href>`:** every relative address and every name in its scripts and styles is `unfollowed`. No page of the 24 projects has both.
- **An `import` in a script** follows the browser, or Vite in a Vite project.

| `import` in a page | No Vite | Vite project |
|---|---|---|
| `"./a.js"`, `"../a.js"` | that very file | that very file, then step 6 |
| `"/a.js"` | `unfollowed` | an alias or the root of the project, with step 6. When the public folder holds such a file too, `ambiguous`. Code that only the public folder holds is `unfollowed`: Vite's build refuses it. An image or a font there is followed, and so is `"/a.js?url"` |
| `"vue"` | the import map; without one `outside` | an alias, or the file of a package that Vite loads |
| a name or path that the import map of the page holds | what the map says | `unfollowed`: Vite does not read the map and the browser does |

The first column holds too for a page outside Vite's `root` and for one of its public folder. There `"/a.js"` is the file of the public folder. Vite reads an `import` as it is written, so `"./a%20b.js"` does not find `a b.js`.

**The file of a package.** Vite is not TypeScript, so a script of a page can load another file than a `.ts` file with the same `import` gets. Of `exports` and `imports` Vite enters `import`, `module`, `browser` and `default`, in the order they are written, and never `types`. Without `exports` it takes `browser`, `module`, `jsnext:main`, `jsnext` or `main`, else the `index`. A built file that the repository does not hold leads to its source, as in TypeScript. These answer `unfollowed`:

- `development` or `production` gives the server another file than the build.
- `browser` is an object, or names another file than `module`.
- The configuration writes `conditions` and `exports` name more than one file, or it writes `mainFields` and the package has a `package.json` without `exports`.
- The entry names no file and no source.
- `paths` or `baseUrl` of a tsconfig name another file, or alone name one: only a plugin makes Vite read them.

An `import()` in a classic script is answered as one in a module, though Vite leaves that script as it is and a name of a package loads nothing there.

A name that no package can have, such as `"{{ url }}"` or `"<%= x %>"`, is `unfollowed` and never `outside`: a template fills it in. The resolver tells it by the characters `{`, `<`, `%` and `$`, because the list of signs belongs to the reader.

`require("x")` in a page is found only as a file, `"./x.js"`. Everything else is `unfollowed`: the page does not say which loader gives it `require`.

**The import map.** A key that starts with `/`, `./` or `../` is an address: it and the `import` are both joined to the folder of the page before they are compared, so the key `"./a.js"` also holds for `import "../app/a.js"` in a page of `app/`. They are compared as a browser writes them: `./é.js` is `./%C3%A9.js`, and `./%61.js` is not `./a.js`. An exact key goes before a key that ends in `/`, and of those the longest wins. The value is an address of the page: steps 1 to 4, and only when it starts with `/`, `./`, `../` or a scheme. When several maps hold a key, the first map wins; when one map writes a key in two ways, the last.

These answer `unfollowed`:

- a key whose value is none of those, and a key that ends in `/` with a value that does not
- a key that `scopes` holds
- every name when a map is no valid JSON, or has an `href`, which makes it none inside `svg`
- a name from a map that stands after a module script or after a script with an `import()` in it. The map does hold for the scripts below it, but the resolver does not know which script asks. None of the 857 pages with a map that the review read, nearly all of three.js, has a module script before it
- an address of the page beside a key that starts with `/`, or the other way round, when both end in the same name or a folder could be the same: only the server knows where the site starts
- an address beside a key that climbs above the repository, and a key `//host/…`, which takes the scheme of the page
- every key of the map after a `<base href>`, because keys and values count from the base

## Pages, templates and files read in part

**Runes does not sort files into pages and templates. It judges each address.** Angular, Django, Go, Thymeleaf and others give their templates the ending `.html`, and no list of signs tells them apart for certain: `{{ x }}` alone fits seven of them, and one of the seven is Vue in a plain page.

| Written in the file | Answer |
|---|---|
| an address with a sign of another tool in it | one use, `unfollowed`. The signs: `{{`, `{%`, `<%`, `<?`, `${`, `@{`, `#{`, `~{`, `[[`, `%NAME%` with three capital letters or more (`%CE%` is a piece of an encoded Greek letter, and so is the start of `%A9ABC%` in `%C3%A9ABC%20.png`), and `@` at the start |
| a `srcset` or an `imagesrcset` with a sign anywhere in its value | one use, `unfollowed`, with the whole value as its `specifier`, on the line the value starts on. It is not cut, and none of its parts is read: the commas and white space inside a sign are not the ones a browser cuts at |
| `{% extends … %}`, `{% include … %}`, `{% import … %}`, `{% from … %}` in the text | one use, `unfollowed`, with the tag as its `specifier` |
| `{{ template "…" }}`, `{{ block "…" }}` in the text, with `-` inside the braces or without | the same, when a quote, a backquote, `$` or `(` follows the word. Django's `{{ block.super }}` and Angular's `{{ template.title }}` are values and no use |
| `partial`, `partialCached`, `partials.Include` and `partials.IncludeCached` of Hugo, anywhere inside the braces: `{{ partial "…" . }}`, `{{ with partial "…" . }}`, `{{ $v := partial "…" . }}`, `{{ return (partial "…" .) }}` | the same, one use for each pair of braces, when a quote, a backquote, `$` or `(` follows the word, or a `.` after white space, as in `{{ partial .Name . }}`. Not in a string of the template, and not as a field (`.partial`). `include` and `import` in the braces of a Go template name templates and not files, so they give no use |
| `th:replace`, `th:insert`, `th:include`, and the same as `data-th-replace`, `data-th-insert`, `data-th-include` | the same, with the value as its `specifier` |
| an element or an attribute that starts inside a comment or the braces of a template: `{# <img src="x.png"> #}`, `{% trans "see src=x.png" %}` | its address is `unfollowed`, whatever it looks like. An attribute of the same name outside the braces goes before it |
| a tag that pulls in a file, inside a comment of the template | no use |
| any other address, `src="../b/x.png"` | read as in a page |

The comments are `{# … #}`, `{% comment %} … {% endcomment %}`, `{{/* … */}}`, `{{!-- … --}}`, `{{-- … --}}`, `<%-- … --%>`, `<#-- … -->`, `{* … *}`, `@* … *@` and `#* … *#`; the braces are `{{ … }}`, `{% … %}`, `<% … %>` and `<? … ?>`. A mark that nothing closes is text and hides nothing. What stands between two tags, as in `{% if a %}<img src="x.png">{% endif %}`, is text of the page.

The last line of the table is safe by measurement. In the six projects of templates 32 such addresses reach a file, and all are right: 27 in one plain test page of Django, two in Thymeleaf, whose templates are meant to open as pages, and three in one Angular template. A review of 22 more projects with templates of ten engines (Angular, AngularJS, Thymeleaf, Django, Jinja, Hugo, Jekyll, Twig, Fluid, Twirl) found 2183 addresses, of which 284 reach a file, 283 of them right.

**How a consumer learns that a file was read in part:** the tree has an error (`rootNode.hasError`), or the file gives uses that answer `unfollowed`. A page with an error still gives the uses the tree shows: an error is no reason to pass a page over. Some legal pages report one (a `<p>` left open at the end of the file, `a <3`, `<br/ >`), and with `<html><body><p>b` the whole tree is one error node. Its elements are read all the same. The reader reports an error in 24 of the 12 088 pages and in 147 of the 1801 other files.

## Who uses a page

An Angular component names its template and its stylesheets. That is written in TypeScript, so the TypeScript reader gives it: `templateUrl`, `styleUrl` and each string of `styleUrls` in the object of a class's `@Component(…)`, from the folder of the component, with `./` or without. `specifier` always starts with `.` or `/`, as for `new URL(…, import.meta.url)`. In Angular Components all 642 `templateUrl` lead to a file and name 639 of its 696 templates. A `styleUrl` that names `a.css` where only `a.scss` exists is `unfollowed`. So is an address that starts with `/`: Angular's command line counts it from the folder of the component, its compiler alone from `rootDirs`, and helpers that write `@Component` for AngularJS from the site.

Stencil's `@Component` writes `styleUrl` and `styleUrls` from the same folder, so its strings give uses too. In its object with a stylesheet for each platform, `styleUrls: { ios: './a.ios.scss', md: './a.md.scss' }`, each plain string gives a use, as in an array.

`templateUrl` anywhere else, such as in a route of AngularJS, counts from the page and gives no use.

## What a rule meets in the tree

- Attributes stand in three nodes: `start_tag`, `self_closing_tag` and `void_element`. A rule that looks in `start_tag` alone misses every `<img>` and `<link>`.
- Names of elements and attributes come as they are written, `<IMG SRC=…>` too. Compare them in lower case.
- `&amp;` in a value is an `entity` node. Nothing is decoded.
- `<textarea>`, `<title>` and `<iframe>` hold text and no elements.
- A `<` followed by white space and a name is read as the start of a tag, where the browser reads text: `<p>a < img src=x.png></p>` holds an image, and the tree has no error. Runes asks the text and gives no use for such an element. A rule asks it too: only a letter after `<` makes an element. `< script` is read as a script, so what follows it may be lost to the reader.

## Known limits

A wrong edge or a missing one can come from these. None is reported by itself, so each says what to do.

| Limit | What you can do |
|---|---|
| A tag written inside another one that has no `>` yet (`<p <img src=x.png>`), and a tag inside `<!x …>`, `</ …>` or `<![CDATA[…]]>`, is an element to the reader and none to a browser. The tree has an error there, and Runes gives the uses all the same. Met on none of 1096 pages compared. | Ask `rootNode.hasError`, and look at the line of an edge you doubt. |
| Which element stands in which can differ from the browser without an error, most often for a script after `</body>`. Elements and attributes were the same on all but ten of 5315 pages compared. | A rule that reads trees does not rely on what holds what. |
| A template may be served from somewhere else, so an edge is wrong if a file of that name stands beside it by chance. The one wrong edge of the review was PaperMod, a Hugo theme: it writes `../index.json` for a file Hugo makes, and beside the template stands the template of that file. | Check an edge from a file that another tool serves. |
| A quote inside a sign ends the value for the reader, so `title="{% trans "a" %} <img src='x.png'>"` holds an element for the reader and only text for a browser, and its address is followed. | Use single quotes inside the sign. |
| What Smarty, Velocity, Blade and Razor write in the middle of an address (`{$x}`, `$x`, `{!! $x !!}`, `a/@x`) is no sign. Such an address finds no file, because no folder has that name, unless `..` leaves the folder again: `{$x}/../a.png` reads as `a.png`. | Check an edge from a template of these four that goes through `..`. |
| A plain name that holds a sign, such as `@2x.png`, `[[slug]].html` or `%TEMP%.png`, is `unfollowed`. | For a name that starts with `@`, write `./@2x.png`. |
| `a&copy.png` reads as written, and a browser reads `a©.png`. None of the 24 projects writes such an address. | Write `a&amp;copy.png`. |
| A `<source>` outside `picture`, `video` and `audio`, and a `preload` without `as`, load nothing and give their edge. | Take the element out, or give it what it lacks. |
| An `<img loading="lazy">` before the `<base href>` counts from the base in Chromium, and Runes reads it from the page. | Put `<base>` first. |
| A script inside `<frameset>` gives a view, and a browser drops it. A static `import` in a classic script gives its edge, and a browser runs nothing of such a script. | Give the script `type="module"`, or take it out. |
| In a Vite project an address without `./` that an alias holds is `unfollowed` when the alias leads elsewhere than the folder of the page: Vite's build asks its aliases first and its server does not. | Write `./part/a.js` for the file beside the page. |
| Runes does not see a `root` or a `base` given on the command line (`vite web`), one that code of the configuration writes under a computed key (`config[k] = …`), or a `process.chdir` in the configuration, which moves the default `root`. An address that starts with `/` can then lead to a wrong file. | Write `root` and `base` as plain strings in the configuration. |
| In a Vite project an address without the `/` that only the public folder holds is `unfollowed`: 6 of 231 relative addresses in Vite projects, all in Babylon.js. | Write it from the start of the site, `/x.png`. |
| Eleventy, Hugo and Jekyll move pages, and a relative address is read from the source, so an edge is wrong if a file of that name stands there too. | Check an edge from a page of such a project. |

## Left out

| What | Why |
|---|---|
| edges from tags of Django, Jinja, Hugo, Go and Thymeleaf | the owner's decision: in a template of another tool Runes says that it does not know. The names count from folders that `settings.py` or a loader sets. In Wagtail 529 of 541 names fit one file, in Django's own repository 107 of 216 fit several. A step of its own when a project needs it |
| Twirl's `@main(…)`, Handlebars, EJS, Liquid's `render` | Twirl calls a function of Scala. The other three stand in none of the 24 projects |
| Eleventy, Hugo and Jekyll, which move pages | no page of the 24 projects stands under an Eleventy configuration (see "Known limits") |
| `/x.png` under Parcel, webpack, Create React App, Next.js, Astro and Nuxt | each serves `/` from a folder of its own, and some from two. No project of the 24 uses Parcel or Create React App. The answer is `unfollowed` |
| server includes, `<!--#include file="…" -->`, and the ending `.shtml` | none in the 24 projects. The seven that look alike in pdf.js belong to its own tool |
| `.xhtml` and `.xht` | XML has other rules, and this grammar reads HTML |
| `background` on a table, `<script href>` inside `svg`, `scopes` of an import map | the browser loads them; nobody in the 24 projects writes them |
| `srcdoc` of an `iframe` | a whole page inside an attribute: twice in the 24 projects |
| a name of an import map in a `.js` file the page loads | two pages can give one name two meanings, and an answer would need every page of the repository |
| `url()` in an attribute of SVG, `mask="url(m.svg#a)"`, and `<meta itemprop="image">` | the first names a part of the same page nearly always; no page of the review names another file. The second is read by search engines and stands once there |
| names: `<x-card>` to its `customElements.define`, `id`, `class` | the page does not say which file they come from |
| images in the `<template>` of a Vue component, `template` and `styles` in an Angular component | the first needs a reader of Vue templates, the others are strings of a script |
| pages named by `vite.config`, `angular.json`, HtmlWebpackPlugin, Django's `render()`, Spring, Go's `embed` or Rust's `include_str!` | each is a use of another language or a setting, with rules of its own |
| `%PUBLIC_URL%` and `%VITE_X%` | values of a build. The address is `unfollowed` |

## The language and its grammar

| | |
|---|---|
| id | `html` |
| endings | `.html`, `.htm` |
| display name | HTML |
| grammar file | `tree-sitter-html.wasm`, 44 277 bytes, 18 659 packed |
| comment node | `comment` |
| comment mark | `<!--` |

The pin is `WillBooster/tree-sitter-html` at `825bd9b4eaa24429b1d0a178dc83819615b3bc62` with `generate: true` and two patches:

1. `tree-sitter-html-standard-runtime.patch` takes out a shortcut that only the runtime of its authors has. `web-tree-sitter` loads the grammar after it.
2. `tree-sitter-html-comments.patch` ends a comment where the browser ends it. With it 32 KB of comments nobody closed are read in under 1 ms, and without it in 5.5 s.

The official grammar makes up elements from the text of a `<textarea>` on 380 of 552 pages of mdn/css-examples and reports nothing. This one makes up none there. The licence is MIT, `Copyright (c) 2014 Max Brunsfeld`. The table of named character references comes from the HTML Standard, under BSD-3-Clause. `grammars/licenses/html.txt` holds both texts.

**Never hand this grammar an old tree.** `parser.parse(text, oldTree)` throws and leaves the parser unusable. The parser host of Runes always reads from the start.
