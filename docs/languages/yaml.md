# YAML

One grammar reads YAML. Runes reads YAML files; it gives no edges from them, so relations written inside a YAML file are not read.

## What the grammar reads

| Written | Answer |
|---|---|
| a file of any length, with LF or CRLF | a tree |
| up to 252 levels of block nesting | a tree without errors |
| deeper block nesting | an error |
| `[…]` and `{…}` nested in one another, 5,000 levels deep | a tree without errors |
| a bad line after the first entry of the file, such as `x: -` | an error, and the lines after it are still read |
| a bad line before the first entry, such as `{{- if .x }}` or `<<<<<<< HEAD` on line 1 | an error. Nothing after it may have a node, as before the patch |
| a line indented by 32,768 spaces or more | it can take tens of seconds, and no time budget stops it |
| a null byte | an error. Nothing after the byte has a node |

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

**Ask for an error before asking what is missing.** A file with an error was not read as written.

**Give a parse a time budget.** To read past an error the grammar tries many readings of the line, and the time grows about with the square of its length: a damaged line of 8 KB with many colons takes about 2 to 6 seconds of processor time. Pass `progressCallback` ([api.md](../api.md), "Stopping a parse").

The pin is `tree-sitter-grammars/tree-sitter-yaml` at `7708026449bed86239b1cd5bce6e3c34dbca6415` (0.7.2) with one patch, `patches/tree-sitter-yaml-long-deep-broken.patch`, and `generate: false`: the patch changes the generated `parser.c`, which generating again would undo. A file that had no error under the unpatched grammar has the same tree, node by node.

`commentTypes` is `comment`, and `commentDelimiters` is `#`. Files are YAML by the endings `.yaml` and `.yml`.
