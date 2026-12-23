// Moved from Yggdrasil source/cli/tests/unit/relations/reference-case-runner.ts. The one relation reference-case harness: `runCase('<id>')` is the body of every `it('<id>')` in the matrix suites, and the catalogue (reference/relations/<language>/<id>.md) is its only input.
//
// The runner does not reimplement name resolution. It loads the case, builds an in-memory project from its `## Files`, and drives the real pipeline over the real extractor, symbol table and resolver: the universe symbol table from extractor.declarations(), the C# global-using pre-pass, then the per-reference ordered-candidate walk (resolved: edge and stop; a nearer ambiguous: silence the group; absent: continue). It then asserts every `## Expect` line and that no unexpected cross-owner edge appears, so a case cannot pass while emitting a spurious edge. A line `<file>:<line> answers <answer>` holds what the resolver's `classifyUse` answers for the uses written on that line: the answers listed for one line are exactly the distinct answers of its uses, each written as `resolved <file>`, `ambiguous <file>, <file>, ...`, or `absent`, followed by its reason (`outside`, `unfollowed`, or `unowned <file>`) when it has one.
//
// A fence that opens with `asset` (```asset path=r/img/a.png) is a file that is owned and never parsed, whatever its ending: an image, a font, or a source file that only has to be there. A path with a space is written in quotes: path="r/img/a b.png". A `.css`, `.scss` or `.less` file is a source like any other; any other ending that has no grammar language and is no support file below is an error.
//
// Ownership follows the catalogue's `node:<id>` convention: a file at `<root>/<id>/<...>` belongs to `<id>`, the basename of its parent directory, unless its fence names one: ```java path=src/test/java/com/a/OwnerTest.java owner=tests. The attribute is what lets two source roots of one package (`src/main/java/com/a`, `src/test/java/com/a`) be two owners. Only the case's source files are owned; any other file (a support file, or a file the resolver finds on disk) is unowned, exactly as an owner index built from one exact mapping per source file answers.
//
// A fence's code keeps the LF line ends of the case file, unless the fence ends with `eol=cr`, which ends every line with a lone CR, as old Mac files do: ```ts path=r/app/use.ts eol=cr. A line in `## Expect` is the line an editor shows, counted by LF, CRLF and lone CR alike.
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from '../helpers/expect.mjs';
import { withParsedFiles, CATALOGUE_ROOT } from '../helpers/tree-sitter.mjs';
import { getLanguageForExtension, grammarExtensionForPath, relationLanguageForPath } from '@chrisdudek/runes/grammars';
import {
  extractorForLanguage, embeddedViews, buildCsharpProjectScopes, buildCsharpReachability, SymbolTable, makeResolver, resolveDetectedEdges, makeResolvePathToFile, listedFileView,
} from '@chrisdudek/runes/relations';
import {
  csharpUses, collectGlobalUsings, collectGlobalUsingAliases, collectGlobalUsingStatics,
} from '../helpers/internal/relations.mjs';

/** Support-file basenames the path resolvers read but never parse as source. A `## Files` block whose extension has no grammar language is accepted only when its basename is one of these (anything else is a typo and throws). Go reads go.mod (and go.work), PHP reads composer.json, C/C++ reads compile_commands.json, Rust reads Cargo.toml, C# reads Directory.Build.*, the TS resolver reads .npmrc and the lockfiles to know the package manager and .babelrc for its module-resolver aliases; the lock and sum files are harmless to materialize. */
const CONFIG_BASENAMES = new Set(['.npmrc', '.babelrc', 'yarn.lock', 'compile_commands.json', 'go.mod', 'go.work', 'go.sum', 'composer.json', 'Cargo.toml', 'Cargo.lock', 'Directory.Build.props', 'Directory.Build.targets']);

/** Python project manifests the Python resolver reads for its source roots. `pyproject.toml` has a grammar (TOML), so like the TS project files below these are recognised by basename before the language lookup: materialized for the resolver, never parsed, never owned. */
const PYTHON_MANIFEST_BASENAMES = new Set(['pyproject.toml', 'setup.cfg', 'pytest.toml', '.pytest.toml', 'pytest.ini', '.pytest.ini', 'tox.ini']);

/** Support-file extensions accepted the same way: a C# project file scopes global usings to its project and carries `<Using>` items. */
const CONFIG_EXTENSIONS = new Set(['.csproj']);

/** TS/JS project files the TS resolver reads (tsconfig*.json, package.json). They carry a `.json` extension, which maps to the JSON grammar, so they are recognised by basename before the language lookup: materialized for the resolver, never parsed, never owned. */
const TS_CONFIG_BASENAME = /^(?:(?:tsconfig|jsconfig)(?:\.[\w-]+)*\.json|package\.json)$/;

const COMPONENT_EXTENSIONS = new Set(['.vue', '.svelte']);

const PAGE_EXTENSIONS = new Set(['.html', '.htm']);

/** What is parsed of a file: the file itself, or each view of a component, under the view's grammar extension. A page is parsed as itself, and its views beside it. */
function piecesOf(f) {
  const extension = path.extname(f.path).toLowerCase();
  const itself = { path: f.path, code: f.code, language: f.language };
  const views = () => embeddedViews(f.path, f.code).map((view) => ({ path: view.parsePath, code: view.content, language: view.language }));
  if (PAGE_EXTENSIONS.has(extension)) return [itself, ...views()];
  return COMPONENT_EXTENSIONS.has(extension) ? views() : [itself];
}

/** The owner a file belongs to: the basename of its parent directory. */
function ownerOfPath(filePath) {
  const segs = filePath.split('/');
  return segs.length >= 2 ? segs[segs.length - 2] : '';
}

/** Parses the YAML-ish frontmatter block (key: value lines only, enough for cases). */
function parseFrontmatter(block) {
  const out = {};
  for (const raw of block.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    out[key] = value;
  }
  return out;
}

/** The text under a `## <name>` heading, up to the next `## ` heading or the end. */
function sectionBody(body, name) {
  const start = new RegExp(`(^|\\n)##\\s+${name}\\s*\\n`).exec(body);
  if (!start) throw new Error(`missing required section ## ${name}`);
  const rest = body.slice(start.index + start[0].length);
  const next = /\n##\s+/.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

/** A fence's code with the line ends its `eol` attribute names: `cr` ends every line with a lone CR; without the attribute the code keeps the LF of the case file. */
export function withLineEnds(code, eol) {
  return eol === 'cr' ? code.replace(/\n/g, '\r') : code;
}

/** Reads and parses `reference/relations/<language>/<id>.md` into a structured case. */
export function loadCaseDoc(id, mdPath) {
  const text = readFileSync(mdPath, 'utf-8');
  const fmMatch = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!fmMatch) throw new Error(`reference-case ${id}: missing frontmatter block`);
  const fm = parseFrontmatter(fmMatch[1]);
  const language = fm.language;
  if (!language) throw new Error(`reference-case ${id}: frontmatter has no language`);
  const expectation = fm.expectation;
  if (expectation !== 'edge' && expectation !== 'silence') throw new Error(`reference-case ${id}: expectation must be edge|silence, got ${fm.expectation}`);
  const body = text.slice(fmMatch[0].length);

  const files = [];
  const configFiles = [];
  const assets = [];
  const fenceRe = /```([a-zA-Z+]*)\s+path=(?:"([^"\n]+)"|([^\s`"]+))(?:[ \t]+owner=([^\s`]+))?(?:[ \t]+eol=(cr))?\n([\s\S]*?)```/g;
  const filesSection = sectionBody(body, 'Files');
  let m;
  while ((m = fenceRe.exec(filesSection)) !== null) {
    const [, fence, quoted, bare, owner, eol, text] = m;
    const code = withLineEnds(text, eol);
    const fpath = quoted ?? bare;
    if (fence === 'asset') { assets.push({ path: fpath, code, owner: owner ?? ownerOfPath(fpath) }); continue; }
    const ext = path.extname(fpath);
    const base = path.posix.basename(fpath);
    // A Vue/Svelte component has no grammar of its own; relation extraction reads its views (embeddedViews), and so does this runner. The language of the component is the one of its first view.
    const lang = TS_CONFIG_BASENAME.test(base) || PYTHON_MANIFEST_BASENAMES.has(base) || CONFIG_BASENAMES.has(base) ? null : (getLanguageForExtension(grammarExtensionForPath(fpath)) ?? (COMPONENT_EXTENSIONS.has(ext) ? embeddedViews(fpath, code)[0]?.language ?? 'javascript' : null));
    if (lang) files.push({ path: fpath, language: lang, code, owner: owner ?? ownerOfPath(fpath) });
    else if (CONFIG_BASENAMES.has(base) || CONFIG_EXTENSIONS.has(ext) || TS_CONFIG_BASENAME.test(base) || PYTHON_MANIFEST_BASENAMES.has(base)) configFiles.push({ path: fpath, code });
    else throw new Error(`reference-case ${id}: no language for extension '${ext}' (${fpath})`);
  }
  if (files.length === 0) throw new Error(`reference-case ${id}: ## Files has no path-tagged code blocks`);
  // The relation language, as extraction decides it: a `.h` beside C++ files is C++.
  for (const f of files) {
    const dir = path.posix.dirname(f.path);
    const siblings = [...files, ...configFiles, ...assets].filter((o) => path.posix.dirname(o.path) === dir).map((o) => path.posix.basename(o.path));
    f.language = relationLanguageForPath(f.path, () => siblings) ?? f.language;
  }

  const expectEdges = [];
  const expectAnswers = new Map();
  let expectSilence = false;
  for (const raw of sectionBody(body, 'Expect').split('\n')) {
    let line = raw.trim();
    if (line.startsWith('-')) line = line.slice(1).trim();
    if (line === '') continue;
    const stripped = line.replace(/#.*$/, '').trim();
    if (stripped === '') continue;
    if (stripped === 'silence') { expectSilence = true; continue; }
    const answer = /^(\S+):(\d+)\s+answers\s+(\S.*)$/.exec(stripped);
    if (answer) {
      const at = `${answer[1]}:${Number(answer[2])}`;
      if (!expectAnswers.has(at)) expectAnswers.set(at, new Set());
      expectAnswers.get(at).add(answer[3].replace(/\s+/g, ' '));
      continue;
    }
    const edge = /^(\S+):(\d+)\s*->\s*node:(\S+)$/.exec(stripped);
    if (!edge) throw new Error(`reference-case ${id}: unparseable ## Expect line: '${raw.trim()}'`);
    expectEdges.push({ fromFile: edge[1], line: Number(edge[2]), owner: edge[3] });
  }
  if (!expectSilence && expectEdges.length === 0) throw new Error(`reference-case ${id}: ## Expect has neither an edge line nor a 'silence' line`);
  return { id, language, expectation, files, configFiles, assets, expectEdges, expectSilence, expectAnswers };
}

/** Every case `.md` of the catalogue: `{ id, language, mdPath }`. */
export function listCases() {
  const out = [];
  for (const dir of readdirSync(CATALOGUE_ROOT, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const f of readdirSync(path.join(CATALOGUE_ROOT, dir.name))) {
      if (f.endsWith('.md')) out.push({ id: f.slice(0, -3), language: dir.name, mdPath: path.join(CATALOGUE_ROOT, dir.name, f) });
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

function locateCaseMd(id) {
  for (const entry of readdirSync(CATALOGUE_ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(CATALOGUE_ROOT, entry.name, `${id}.md`);
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`reference-case ${id}: no <language>/${id}.md under ${CATALOGUE_ROOT}`);
}

/** Materializes the case's files into a throwaway project root, so the path resolver sees exactly the layout the catalogue documents. The caller removes it. */
function materializeProject(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'runes-refcase-'));
  for (const f of files) {
    const abs = path.join(root, f.path);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, f.code, 'utf-8');
  }
  return root;
}

/** The cross-owner edges the real pipeline emits for one case: `{ fromFile, line, owner }`. By default the resolvers read a throwaway directory holding the case's files; with `through: 'view'` they read a `listedFileView` of the same files and the project root names a directory that does not exist, so any read that bypasses the view finds nothing and the case fails. With `answers`, it returns instead the answers of the uses on each line the case's `answers` lines name, as a map from `<file>:<line>` to the set of answers written as those lines write them. */
export async function caseEdges(doc, through = 'disk', { answers: wantAnswers = false } = {}) {
  const pieces = doc.files.flatMap((f) => piecesOf(f).map((piece) => ({ file: f, piece })));
  return withParsedFiles(
    pieces.map(({ piece }) => piece),
    async (parsedFiles) => {
      const parsedByPath = new Map(doc.files.map((f) => [f.path, []]));
      pieces.forEach(({ file, piece }, i) => parsedByPath.get(file.path).push({ ...parsedFiles[i], path: file.path, language: piece.language }));

      // The universe symbol table: extractor.declarations() over every file of the case.
      const symbolTable = new SymbolTable();
      for (const f of doc.files) {
        for (const parsed of parsedByPath.get(f.path)) {
          for (const decl of extractorForLanguage(parsed.language)?.declarations(parsed) ?? []) symbolTable.declare(parsed.language, decl.symbolKey, f.path);
        }
      }

      const owned = new Map([...doc.files, ...doc.assets].map((f) => [f.path, f.owner]));
      const ownerIndex = { ownerOf: (file) => owned.get(file) };

      const everyFile = [...doc.files, ...doc.configFiles, ...doc.assets];
      const projectRoot = through === 'view' ? path.join(os.tmpdir(), `runes-refcase-absent-${process.pid}-${doc.id}`) : materializeProject(everyFile);
      const contents = new Map(everyFile.map((f) => [f.path, f.code]));
      const files = through === 'view' ? listedFileView(contents.keys(), (p) => contents.get(p)) : undefined;
      try {
        // The C# global-using pre-pass: per-project namespace prefixes and aliases.
        const csharpScopes = buildCsharpProjectScopes(
          projectRoot,
          doc.files.filter((f) => f.language === 'csharp').map((f) => ({
            path: f.path,
            globalPrefixes: collectGlobalUsings(parsedByPath.get(f.path)[0]),
            globalAliases: collectGlobalUsingAliases(parsedByPath.get(f.path)[0]),
            globalStatics: collectGlobalUsingStatics(parsedByPath.get(f.path)[0]),
          })),
          { files },
        );
        const reach = buildCsharpReachability(projectRoot, doc.files.filter((f) => f.language === 'csharp').map((f) => f.path), { files });
        const resolver = makeResolver({ ownerIndex, symbolTable, resolvePathToFile: makeResolvePathToFile(projectRoot, ownerIndex.ownerOf, undefined, { files }), reach });
        const edges = [];
        const answers = new Map();
        for (const f of doc.files) for (const parsed of parsedByPath.get(f.path)) {
          const { language } = parsed;
          const extractor = extractorForLanguage(language);
          if (!extractor) continue;
          const fromOwner = f.owner;
          const detected = language === 'csharp'
            ? csharpUses(parsed, { projectGlobalUsings: csharpScopes.get(f.path)?.usings ?? [], projectGlobalUsingAliases: csharpScopes.get(f.path)?.aliases ?? [], projectGlobalStatics: csharpScopes.get(f.path)?.statics ?? [] })
            : extractor.uses(parsed);
          for (const { line, owner } of resolveDetectedEdges(detected, resolver, f.path, language)) {
            if (owner !== fromOwner) edges.push({ fromFile: f.path, line, owner });
          }
          for (const dep of detected) {
            const at = `${f.path}:${dep.line}`;
            if (!doc.expectAnswers?.has(at)) continue;
            if (!answers.has(at)) answers.set(at, new Set());
            answers.get(at).add(typeof resolver.classifyUse === 'function' ? describeAnswer(resolver.classifyUse(dep.candidates, f.path, language)) : 'no answer: the resolver has no classifyUse');
          }
        }
        return wantAnswers ? answers : edges;
      } finally {
        if (through !== 'view') rmSync(projectRoot, { recursive: true, force: true });
      }
    },
  );
}

/** One answer of `classifyUse` as an `## Expect` line writes it. */
function describeAnswer(answer) {
  if (answer.kind === 'resolved') return `resolved ${answer.resolvedFile}`;
  if (answer.kind === 'ambiguous') return `ambiguous ${(answer.candidates ?? []).join(', ')}`;
  return ['absent', answer.reason, answer.resolvedFile].filter((part) => part !== undefined).join(' ');
}

/** Runs one reference case end to end and fails when the documented `## Expect` is not met or an unexpected edge appears. */
export async function runCase(id) {
  const doc = loadCaseDoc(id, locateCaseMd(id));
  const edges = await caseEdges(doc);
  const edgeKey = (e) => `${e.fromFile}:${e.line}->${e.owner}`;
  // The same case through a listed view of its own files, over a project root that is not there, gives the same edges: no resolver reads past the view.
  const viewEdges = await caseEdges(doc, 'view');
  expect(viewEdges.map(edgeKey).sort(), `case ${id}: the edges through a listed view differ from those on disk`).toEqual(edges.map(edgeKey).sort());
  const actual = new Set(edges.map(edgeKey));
  const expected = new Set(doc.expectEdges.map(edgeKey));
  // One dependency, one report: the same file:line -> owner is never emitted twice.
  const duplicates = edges.map(edgeKey).filter((k, i, all) => all.indexOf(k) !== i);
  expect(duplicates, `case ${id}: edge reported more than once: ${duplicates.join(', ')}`).toHaveLength(0);
  for (const e of doc.expectEdges) expect(actual, `case ${id}: expected edge ${edgeKey(e)} not emitted (got ${[...actual].join(', ') || 'none'})`).toContain(edgeKey(e));
  for (const a of actual) expect(expected, `case ${id}: unexpected cross-owner edge ${a}`).toContain(a);
  if (doc.expectSilence && doc.expectEdges.length === 0) expect(edges, `case ${id}: expected silence but emitted ${edges.map(edgeKey).join(', ')}`).toHaveLength(0);
  if (doc.expectAnswers.size === 0) return;
  for (const through of ['disk', 'view']) {
    const answers = await caseEdges(doc, through, { answers: true });
    for (const [at, want] of doc.expectAnswers) {
      expect([...(answers.get(at) ?? [])].sort(), `case ${id}: the answers of the uses on ${at} (${through})`).toEqual([...want].sort());
    }
  }
}
