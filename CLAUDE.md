# Runes

Runes is shared code for the Yggdrasil tool family (Yggdrasil, Grain, Jarl). It is not a family member for users: nobody installs Runes to do anything. Tools vendor it (Grain, Jarl) or install it from npm (Yggdrasil). Read `README.md` for the entry rule and the "never in Runes" list before adding anything.

Issues, releases, research and the family canon live in Althing: https://github.com/krzysztofdudek/Althing

## Design and architecture

Design: `docs/api.md` and `docs/languages/`. Architecture: `docs/architecture.md`. Law: `.lawcheck/`. Changes start there, with the skill `drawing-board`. Whoever writes code does not touch the law, new types included. What is designed and has no code is marked `(not built yet)`; the change that builds it removes the mark.

## Check command

`npm run check` runs what CI runs on Linux for every push and pull request but the law (Windows and macOS run only before a release, or when somebody starts the workflow by hand with that choice): the TypeScript build, the grammar build into `.grammars/` (the recipe, from the cache in `~/.cache/runes/grammars` when warm), the test suite (which includes the guard over this repository's own `src/`, `tools/` and `scripts/`, the 1856-case relation catalogue, and the vendor tool's end-to-end tests), and the dist freshness check. GitHub runs it for every finished change (below); before a commit run the build and the tests your change touches (`node --test <file>`; for a reader its files in `test/relations/extractors/` and `test/relations/catalogue.test.mjs`), and the whole of it where you cannot reach GitHub. `npm test` alone builds and tests without the freshness check, for use while `dist/` changes are still uncommitted.

`bash scripts/check-change.sh` checks a committed and pushed change as a whole, on GitHub, and ends once with one result: the suite on Node 22 and on Node 24 with its coverage, the law, and the corpus with every oracle. `--push` pushes the branch first, and any further command in quotes runs beside them. Run it before the change is handed over, with the newest `origin/main` merged in: only a commit it called `All green` lands, and a commit made after that is checked again. A commit that a run has already checked is not checked twice. `--to <branch>` names the branch on GitHub where the one here has another name. `--here` runs `npm run check`, `npm run law` and `npm run corpus:edges` on this computer instead, for a checkout without `gh`.

What runs where:

- **On your computer, or in its queue (`lease`) where it has one:** the build, the tests your change touches and `npm run law`, before every commit. They are short, and they read files that are not committed yet.
- **On GitHub:** the check of a finished change (above), a round of planted faults (`npm run github -- faults`), the long trials of the readers (`npm run github -- stall [reader...]` and `cut [reader...]`, one job for each reader), and any other long command or a script of the branch (`npm run github -- run "<command>"`; what it leaves in `$RUNES_OUT` comes back as an artifact). Each works from any branch that holds this version of `.github/workflows/ci.yml`.
- At most eight jobs of ordinary runs are at work at once, over all branches: six for checks and two for the rest. A newer run of a branch ends the older one of the same kind. A tag, `main` and a run with `all_systems` are never ended so.

`npm run faults -- [--base <commit>] [files]` breaks each condition a change added or changed, one at a time, and names the ones no test notices. A survivor asks for a test, or shows a condition nobody needs; it turns the run red only with `--strict`. A fault caught by the limit of time or memory alone is named apart, since without the limit it may only make the suite slow. The round writes neither `src/` nor `dist/`. It needs the history of the repository, so the queue, which hands over a snapshot, cannot run it.

Nothing private goes out: before it pushes or starts a run, `npm run github` reads the branch name, the authors, the messages, the file names and the added lines of every commit that is not in `main` or a release branch yet, and the commands it was given (a run shows them to everybody), and refuses a path of a home folder, a secret, a file that is no text, or a name from the list in `~/.config/private-names`, one name on a line. The list is one for all repositories of its owner, stays on the computer and never enters a repository; `RUNES_PRIVATE_NAMES` names another file, for tests. A plain `git push` reads nothing, so push with `--push`. Without a list it refuses too; an empty file says there are no such names. No private project, person or machine is named in the repository, whether the command sees it or not: the list leaves out names that are ordinary words, and a name inside a longer word (`<name>-solutions`) passes.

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
