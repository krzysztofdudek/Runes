# JSON

**(not built yet: the whole page.)** Runes 1.2.0 reads `.json` alone, reports a comma after the last entry and an exponent with a plus (`1e+10`) as errors, and names no comments for JSON.

One grammar reads strict JSON and the looser form that settings files use. Runes reads JSON files; it gives no edges from them.

## What the grammar accepts

| Written | Answer |
|---|---|
| JSON as RFC 8259 has it, `1e+10` included | a tree without errors |
| `// c` and `/* c */` | a `comment` node, which can stand anywhere, before the first value too |
| a comma after the last entry, `[1, 2,]` and `{"a": 1,}` | a tree without errors. The comma is an unnamed `,` before the closing bracket, and the named children are the entries |
| `[,]`, `[1,,2]`, `[1 2]`, `# c` | an error |
| JSON5: `'x'`, a key without quotes, `0x1F`, `.5` | an error |

**A tree without errors does not prove strict JSON.** `package.json`, `composer.json` and `biome.json` may hold neither a comment nor that comma, and the grammar reports neither. `1.e+5` and, at the top of a file, `01e+5` pass as well. A rule that has to know calls `JSON.parse` on the text. A rule that wants only the comma looks for a `,` before a closing bracket and passes over the comments between them.

A `//` comment ends at an LF. In a file whose lines end with a lone CR it runs to the end of the file, and the tree shows no error.

The pin is `tree-sitter/tree-sitter-json` at `254c42a6476413b776221e03982ac8ae159eeb72` with `generate: true` and one patch of one line, `patches/tree-sitter-json-trailing-comma.patch`. Every tree that had no error under the old pin stays the same, node by node.

`commentTypes` is `comment`, and `commentDelimiters` are `//` and `/*`.

## Which files are JSON

By the ending: `.json`, `.jsonc`, `.code-workspace`, `.code-snippets`, `.hujson`, `.webmanifest`, `.jsonld`, `.geojson`, `.topojson`, `.avsc`, `.gltf`, `.har`, `.sarif`, `.ipynb`, `.tsbuildinfo`, `.tfstate`, `.code-profile`, `.JSON-tmLanguage`, `.webapp`, `.mcmeta`, `.slnlaunch`, `.yyp`, `.4DForm`, `.4DProject`.

By the whole name, in its exact case:

- `bun.lock`, `composer.lock`, `deno.lock`, `flake.lock`, `Pipfile.lock`, `MODULE.bazel.lock`, `Package.resolved`, `mcmod.info`;
- `.babelrc`, `.swcrc`, `.hintrc`, `.jshintrc`, `.jscsrc`, `.jslintrc`, `.htmlhintrc`, `.ember-cli`, `.watchmanconfig`, `.arcconfig`, `.all-contributorsrc`, `.nycrc`, `.c8rc`, `.bowerrc`, `.vuerc`, `.auto-changelog`, `.autorc`, `.imgbotconfig`, `.tern-config`, `.tern-project`, `.secrets.baseline`.

A language names such files in `fileNames` of its `LanguageDef`, an optional field. Ruby's `Rakefile`, `Gemfile`, `Guardfile`, `Capfile` and `Brewfile` move there. `grammarExtensionForPath('app/bun.lock')` answers `.json`, as it answers `.rb` for a `Rakefile`.

**Ask by path.** `getLanguageForExtension(grammarExtensionForPath(path))` knows the names. `getLanguageForExtension(extname(path))` does not: the ending of `bun.lock` is `.lock`, which is also the ending of `yarn.lock` and `Cargo.lock`, and those are other languages.

## Left out

| What | Why |
|---|---|
| `.eslintrc`, `.prettierrc`, `.jsfmtrc`, `.releaserc` | each may hold JSON or another format (YAML, or INI for `.jsfmtrc`), and the name does not tell. Read as JSON, a good YAML file would be full of errors. Runes does not look inside a file to guess its language. A consumer whose user names the language passes it to `parseFile`. `.eslintrc.json` and `.prettierrc.json` are read by their ending |
| `.yy`, `.ice`, `.tact`, `.map` | other languages and tools use the same endings: Bison, ZeroC Slice, Tact, linker maps |
| `.json.example`, `.tfstate.backup` | the ending is the last part of a name, and `.example` and `.backup` say nothing |
| the `.sublime-*` endings | a family, and the research does not list its members |
| `.json5` | the form this grammar does not read. `.babelrc` may hold it too; most hold JSON with comments, and `.babelrc.json` is read the same way today |
| `.jsonl`, `.ndjson` | one value on each line is a log and not a settings file, and such files grow large |
| edges from JSON | the format has no way to name a file. Each tool has its own, and Runes reads the settings it needs to follow code |
