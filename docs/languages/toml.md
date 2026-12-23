# TOML

One grammar reads TOML 1.0 and 1.1. Runes reads TOML files; it gives no edges from them.

## What a consumer does

**Ask by path.** `getLanguageForExtension(grammarExtensionForPath(path))` knows the names; `getLanguageForExtension(extname(path))` does not.

**Ask for an error before asking what is missing.** A `{` nobody closed does not end with its line, so such a file can lose the tables after it, more than it lost in Runes 1.2.0. An unclosed multi-line string loses them too, as it did there.

A tree without errors does not prove valid TOML ([below](#known-limits)). A check that has to know asks the tool that reads the file.

## What the grammar accepts

| Written | Answer |
|---|---|
| TOML 1.0, spaces and tabs after a line-ending `\` included | a tree without errors |
| TOML 1.1: line ends, comments and a trailing comma in an inline table, a time without seconds, `\e` and `\xHH` | a tree without errors. A line end in an inline table has no node |

The pin is `tree-sitter-grammars/tree-sitter-toml` at `64b56832c2cffe41758f28e05c756a3a98d16f41` with `generate: true` and one patch, `patches/tree-sitter-toml-10-toml-1.1.patch`. A file that had no error in Runes 1.2.0 has the same tree, node by node.

`commentTypes` is `comment`, and `commentDelimiters` is `#`.

## Which files are TOML

By the ending `.toml`, and by the whole name, in its exact case: `Cargo.lock`, `uv.lock`, `poetry.lock`, `pdm.lock`, `Pipfile`.

## Known limits

The grammar does not report:

- a key or a table defined twice, or defined again as another kind;
- a date that does not exist, such as `2023-02-30`, or a year that does not have four digits;
- an escape that is not a Unicode character, such as `\uD800`;
- a multi-line string closed by six or more quotes, of which TOML allows five;
- TOML 1.1 in a file for a tool that knows 1.0 alone, such as Python 3.14's `tomllib`. A file does not say which version it is.

## Left out

| What | Why |
|---|---|
| the ending `.lock` | `composer.lock` and `flake.lock` are JSON, `yarn.lock` and `Gemfile.lock` have formats of their own |
| `.cargo/config`, Cargo's old name of `.cargo/config.toml` | `fileNames` holds whole file names, and `config` alone says nothing |
| edges from TOML | Runes reads the settings it needs to follow code, such as `Cargo.toml` and `pyproject.toml`, in the language that code is in |
