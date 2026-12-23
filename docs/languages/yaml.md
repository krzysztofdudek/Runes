# YAML

One grammar reads YAML. Runes reads YAML files; it gives no edges from them, so relations written inside a YAML file are not read.

## What a consumer does

**Ask for an error before asking what is missing, or under which key something stands.** A file with an error was not read as written.

**Give a parse a time budget.** To read past an error the grammar tries many readings of the line: a damaged line with many colons takes under 0.2 seconds of processor time at 8 KB and about 1 to 3 seconds at 256 KB. A damaged line of nothing but quotes or aliases (`""""`, `*a *a`) is slower, and its time grows with the square of its length: about 1 to 2.5 seconds at 16 KB, 5 to 12 at 32 KB, and more than 20 at 300 KB. A budget stops all of them. Pass `progressCallback` ([api.md](../api.md), "Stopping a parse"). The runtime calls it every hundred steps, and each step can read to the end of the line or of the blanks, so the calls come further apart as a text grows: at most 0.9 seconds apart in 25,000 random texts of up to 300,000 characters. On a million characters 250 nested levels before a million blank lines took 1.3 seconds from one call to the next. Cap the size of the files you parse as well.

## What the grammar reads

| Written | Answer |
|---|---|
| a file of any length, with LF or CRLF | a tree |
| up to 252 levels of block nesting | a tree without errors |
| deeper block nesting | an error |
| `[…]` and `{…}` nested in one another, 5,000 levels deep | a tree without errors |
| a line of any length, indented by any number of spaces | a tree |
| a bad line, such as `x: -`, or `{{- if .x }}` and `<<<<<<< HEAD` on line 1 | an error, and the lines after it are still read. The line right after a bad one can be lost with it, and what is read can stand in the wrong place (below) |
| a comment behind a mistake on the same line, and the lines of comment right below | no `comment` node: they are part of the error |
| a bad line between a key and its first child, such as `{{- if .x }}` right below `labels:` | an error. The children of that key have nodes inside an error, but no `block_mapping_pair` holds them; the entries after them are read |
| a bad line after the first entry with much text after the mistake: more than about 125 characters in the outermost mapping, more in a nested one | an error. The keys and values after it have nodes inside an error, but no `block_mapping_pair` holds them |
| a double quote that opens before the first entry and never closes | an error. No entry after it has a node: to the reader the whole file is one text |
| a null byte | an error. The rest of its line has no node of its own. The lines below it are read as a document of their own, so a key that stood under another one stands at the root there |

The pin is `tree-sitter-grammars/tree-sitter-yaml` at `7708026449bed86239b1cd5bce6e3c34dbca6415` (0.7.2) with one patch, `patches/tree-sitter-yaml-long-deep-broken.patch`, and `generate: false`: the patch changes the generated `parser.c`, which generating again would undo. A file that had no error under the unpatched grammar has the same tree, node by node.

`commentTypes` is `comment`, and `commentDelimiters` is `#`. Files are YAML by the endings `.yaml` and `.yml`.

## Known limits

**A tree without errors does not prove valid YAML.** The grammar does not report:

- a tag handle declared for one document and used in a later one;
- `%YAML` written twice;
- an empty block scalar with a line indented deeper than its content;
- a tab where the indentation of a block scalar belongs.

It reports an error for text that is valid, or that PyYAML and go-yaml load all the same: a `?` key without a value inside brackets (`{? d}`), a byte order mark before a later document, and a quoted text or a flow collection whose next line is indented too little.

**What a tree does not say:**

- a node holds what is written, not the value: escapes, line folding and the header of a block scalar are the reader's to work out;
- a number or a word such as `true` followed by a tab is named a string;
- `...` without a document before it counts as an empty document;
- a comment between two keys can sit deep inside the collection of the first one;
- a template can pass, because `a: {{ .Values.x }}` is a mapping inside a mapping, and so can plain prose, which is one long text.

**In a file with an error a pair can stand in the wrong place.** Its text is in the file, but the tree around it is a guess:

- in `s:`, `  p:`, `  {{- if .x }}`, `  - n: 1` the list belongs to `p`, and the tree gives it to `s`;
- a nested pair can be the root of a document of its own;
- after a line such as `<<<<<<< HEAD`, text that runs over two lines can take the next key with it: `t: obj` is then a pair with the value `obj` and no key.

In 1,098 damaged files of five public projects, nearly all of them Helm templates, about 260 of 41,700 pairs stood under a wrong key or at the root of a document, in 51 files.

**A template with many bad lines still loses much.** Of about 56,000 pairs a person sees in those files, the tree holds three quarters. In a quarter of the files it holds fewer than half.
