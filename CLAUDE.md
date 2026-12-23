# Runes

Runes is shared code for the Yggdrasil tool family (Yggdrasil, Grain, Jarl). It is not a family member for users: nobody installs Runes to do anything. Tools vendor it (Grain, Jarl) or install it from npm (Yggdrasil). Read `README.md` for the entry rule and the "never in Runes" list before adding anything.

Issues, releases, research and the family canon live in Althing: https://github.com/krzysztofdudek/Althing

## Design and architecture

Design: `docs/api.md` and `docs/languages/`. Architecture: `docs/architecture.md`. Law: `.lawcheck/`. Changes start there, with the skill `drawing-board`. Whoever writes code does not touch the law, new types included. What is designed and has no code is marked `(not built yet)`; the change that builds it removes the mark.

## Check command

`npm run check` runs what CI runs on Linux for every push and pull request but the law (Windows and macOS run only before a release, or when somebody starts the workflow by hand with that choice): the TypeScript build, the grammar build into `.grammars/` (the recipe, from the cache in `~/.cache/runes/grammars` when warm), the test suite (which includes the guard over this repository's own `src/`, `tools/` and `scripts/`, the 1849-case relation catalogue, and the vendor tool's end-to-end tests), and the dist freshness check. Run it before every commit. `npm test` alone builds and tests without the freshness check, for use while `dist/` changes are still uncommitted.

`bash scripts/check-change.sh` checks a committed change as a whole: the check, the law and `npm run corpus:edges`, with one result. Run it before the change is handed over.

`npm run law` checks every file against the law in `.lawcheck/` and plants the mistakes the law must catch. It needs Node 24, so it stands apart from `npm run check`. Run it before every commit too. `lawcheck explain <path>` says what a file is for and what it may use, before you write it (`npx --no-install lawcheck` where no `lawcheck` is on the path).

## Conventions

- Source is TypeScript in `src/`, as `.mts` files, built by `tsc` to `dist/` as `.mjs` with `.d.mts`, target Node 22. Relative imports in source name the output file (`./x.mjs`). `src/relations/` is compiled by `tsconfig.relations.json` without `noUncheckedIndexedAccess` (the code moved from Yggdrasil as it stands); everything else keeps the stricter `tsconfig.json`.
- No module imports `web-tree-sitter` by value: the runtime is injected (`createParserHost`, `ParsedFile.newParser`). A test checks `dist/`.
- Grammar bytes never enter git: `grammars/` holds the manifest, its schema and the patches; the built WASM goes to the gitignored `.grammars/`.
- `dist/` is committed. Every change to `src/` commits the rebuilt `dist/` in the same commit; CI fails otherwise.
- One version covers every subpath. `package.json` `version`, `src/version.mts` `RUNES_VERSION` and the top `CHANGELOG.md` section move together (a test and the release workflow check it).
- Zero runtime dependencies. `web-tree-sitter` is an optional peer dependency, for types only, and its version equals the runtime pin in `grammars/manifest.json` (a test checks it).
- No executables ship in the package: no `bin`, no network at run time.
- No exported identifier carries a family domain word (node as a graph node, aspect, jarl, ticket, mission, loop). The guard enforces it; an exception goes into `guard.allow` with its reason, reviewed like code.
- `tools/vendor.mjs` is plain JavaScript with zero dependencies because consumers copy it verbatim. It runs on Node 22.
- Tests are `node:test` files in `test/`, run against the built `dist/` through the package's own exports. The relation suites moved from Yggdrasil keep their vitest shape through `test/helpers/expect.mjs`; they parse through `test/helpers/tree-sitter.mjs`. Tests that need git create throwaway repositories under the OS temp dir with an explicit identity.
- Never hard-wrap prose. A paragraph, list item or table row is one line in the file, however long; let the editor soft-wrap. This holds for Markdown, code comments and commit bodies alike.
- Releases: the owner bumps the version, updates `CHANGELOG.md`, pushes, and pushes the tag `vX.Y.Z`; `.github/workflows/release.yml` publishes. Agents never publish and never create or push tags.
