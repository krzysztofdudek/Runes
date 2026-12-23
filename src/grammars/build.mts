/**
 * The grammar build recipe: turns manifest pins into the two files a parser loads, `<wasmFile>` and `<name>.node-types.json`, and writes a file only after its bytes were hashed and matched against the pin, whatever its source (see `GrammarSource`). The published package carries every pin's two files in `grammars/built/`, built and verified by the release before the pack, so a consumer installed from npm reads them there first and needs no network, no toolchain and no grammar package; a checkout of the repository has no such files (they never enter git) and goes on to the sources below. Built and downloaded files land in a content-addressed cache named by their sha256 and are re-hashed on every read: a warm cache needs no network and no toolchain, and a damaged entry is evicted, never written out. Source builds are byte-reproducible on Linux and macOS (the same bytes from Linux x64 and macOS arm64), so the pinned sha256 is also the reproducibility check. Windows is the exception, and a source build there is refused before any download: the refusal was written for tree-sitter-cli 0.27.0, whose wasi-sdk (wasi-sdk-34) names its clang `23.1.0-rc3` in the WASM `producers` section on Windows, where the Linux and macOS builds of the same LLVM commit say `23.1.0-wasi-sdk`. For that version the code was byte-identical, and only that metadata string differed, which changes the sha256. The Windows build with tree-sitter-cli 0.27.2 is not verified; on Linux, 0.27.2 builds with wasi-sdk 34.0 and reproduces every pin. On Windows the grammars come from the cache, filled from a Linux, macOS or WSL build.
 *
 * This runs at build time, never at run time: it downloads, checks out repositories and runs the tree-sitter CLI. A consumer calls it from its own build or test script; `@chrisdudek/runes` itself ships no executable.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findInstalledPackage } from './installed.mjs';
import { pinsOfIds } from './pins.mjs';
import { parseGrammarManifest, syntaxNodeTypesFile, type GrammarManifest, type GrammarPin } from './manifest.mjs';

/** The shipped grammars/ directory: the manifest, its schema and the patches. */
export function shippedGrammarsDir(): string {
  return fileURLToPath(new URL('../../grammars/', import.meta.url));
}

/** Where the published package carries the built grammar files: `<wasmFile>` and its node-types.json for every pin. */
export function shippedGrammarFilesDir(): string {
  return path.join(shippedGrammarsDir(), 'built');
}

/** The shipped grammar manifest, parsed and validated. */
export function loadGrammarManifest(): GrammarManifest {
  return parseGrammarManifest(readFileSync(path.join(shippedGrammarsDir(), 'manifest.json'), 'utf8'));
}

export interface BuildGrammarsOptions {
  /** Where `<wasmFile>` and its node-types.json are written. Created when missing. */
  outDir: string;
  /** Language ids to build; every pin when absent. An id of the language table without a pin of its own name stands for the pin of its grammar file; any other name the manifest does not pin is an error. */
  only?: readonly string[];
  /** The manifest to build; the shipped one when absent. */
  manifest?: GrammarManifest;
  /** Directory the patch paths of the manifest are relative to; the shipped grammars/ when absent. */
  patchesRoot?: string;
  /** Directory whose node_modules hold the npm grammar packages and tree-sitter-cli (resolved as from a file in it). Default: the current directory. */
  resolveFrom?: string;
  /** The built grammar files read before any other source, each checked against its pin. Default: the `grammars/built/` the published package carries. */
  shippedDir?: string;
  /** The content-addressed cache. Default: `RUNES_GRAMMAR_CACHE`, else `~/.cache/runes/grammars`. */
  cacheDir?: string;
  /** Ignore the shipped files and the cache and re-derive every non-npm grammar (a reproducibility audit). */
  rebuild?: boolean;
  /** Forbid downloads and source builds: a download or source pin missing from the shipped files and the cache is an error. */
  offline?: boolean;
  /** Progress lines; silent when absent. */
  log?: (line: string) => void;
  /** The platform the recipe runs on; `process.platform` when absent. A source build is refused on `win32` (see the module comment). */
  platform?: NodeJS.Platform;
}

export interface BuiltGrammar {
  language: string;
  wasmFile: string;
  /** How the bytes were obtained: already in `outDir`, from the files the package ships, from the cache, from an npm package, downloaded, or built from source. */
  from: 'out' | 'shipped' | 'cache' | 'npm' | 'download' | 'source';
}

const REPIN_HINT = 'If the pin in the grammar manifest was changed on purpose, set the sha256 to the value above after reviewing the grammar change (the node-types.json diff and the full relation test suite); otherwise what was read, downloaded or built is not the pinned grammar.';

const WIN32_SOURCE_BUILD = (language: string, cli: string, cacheDir: string): string =>
  `grammar ${language} is not in the cache (${cacheDir}) and is built from source, which does not work on Windows: tree-sitter-cli ${cli} compiles there with a wasi-sdk whose clang labels itself differently in the WASM producers section, so the bytes (identical code, different metadata) never match the pin. Build the grammars on Linux, macOS or WSL and copy the cache directory (its files are named by their sha256) to this machine, or point RUNES_GRAMMAR_CACHE at such a copy; buildGrammars then verifies and uses them.`;

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

function verifyPinned(what: string, bytes: Buffer, expected: string): Buffer {
  const actual = sha256(bytes);
  if (actual !== expected) throw new Error(`grammar pin mismatch for ${what}: expected sha256 ${expected}, got ${actual}. Nothing was written. ${REPIN_HINT}`);
  return bytes;
}

function readVerified(file: string, expected: string): Buffer | undefined {
  if (!existsSync(file)) return undefined;
  const bytes = readFileSync(file);
  return sha256(bytes) === expected ? bytes : undefined;
}

function readShipped(file: string, expected: string, log: (l: string) => void, damaged: string[]): Buffer | undefined {
  if (!existsSync(file)) return undefined;
  const bytes = readFileSync(file);
  const actual = sha256(bytes);
  if (actual === expected) return bytes;
  damaged.push(file);
  log(`passed over a shipped grammar file that does not match its pin: ${file} (expected sha256 ${expected}, got ${actual})`);
  return undefined;
}

function readCache(cacheDir: string, expected: string, log: (l: string) => void): Buffer | undefined {
  const p = path.join(cacheDir, expected);
  if (!existsSync(p)) return undefined;
  const bytes = readFileSync(p);
  if (sha256(bytes) === expected) return bytes;
  rmSync(p, { force: true });
  log(`evicted a damaged cache entry ${p}`);
  return undefined;
}

function writeAtomicFile(file: string, bytes: Uint8Array): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  writeFileSync(tmp, bytes);
  renameSync(tmp, file);
}

async function download(url: string): Promise<Buffer> {
  // Three attempts: a release asset or a raw file behind a CDN fails transiently now and then, and a build should not.
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      last = new Error(`HTTP ${res.status}`);
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      last = err;
    }
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  throw new Error(`grammar download failed: ${url} -> ${last instanceof Error ? last.message : String(last)}`);
}

function git(cwd: string, args: string[]): void {
  execFileSync('git', ['-c', 'advice.detachedHead=false', '-c', 'core.autocrlf=false', ...args], { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

function checkout(dir: string, repo: string, commit: string): void {
  mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-q', '.']);
  git(dir, ['fetch', '-q', '--depth', '1', repo, commit]);
  git(dir, ['checkout', '-q', 'FETCH_HEAD']);
}

function treeSitterCli(resolveFrom: string, wanted: string): string {
  const found = findInstalledPackage(resolveFrom, 'tree-sitter-cli');
  if (found === undefined) throw new Error(`building a grammar from source needs tree-sitter-cli ${wanted} installed (a devDependency of the building package).`);
  const bin = path.join(found.dir, process.platform === 'win32' ? 'tree-sitter.exe' : 'tree-sitter');
  const version = execFileSync(bin, ['--version'], { encoding: 'utf8' }).trim().split(/\s+/)[1];
  if (version !== wanted) throw new Error(`the grammar manifest pins tree-sitter-cli ${wanted}, but ${version} is installed: install the pinned version.`);
  return bin;
}

const DENSE_ROWS_KEPT = 2;

// The shape is the one tree-sitter's generator writes. The order of a state's entries by group size decides the bytes of the WASM.
export function sparseParseTable(parserC: string, language: string): string {
  const fail: (why: string) => never = (why) => {
    throw new Error(`grammar ${language}: sparseTable does not know the shape of this parser.c: ${why}`);
  };
  const table = (declaration: string, name: string): { start: number; body: number; end: number } => {
    const start = parserC.indexOf(declaration);
    const end = start < 0 ? -1 : parserC.indexOf('\n};', start);
    if (end < 0) fail(`no ${name}`);
    return { start, body: parserC.indexOf('\n', start) + 1, end };
  };
  const count = /#define LARGE_STATE_COUNT (\d+)/.exec(parserC) ?? fail('no LARGE_STATE_COUNT');
  const states = /#define STATE_COUNT (\d+)/.exec(parserC) ?? fail('no STATE_COUNT');
  const large = Number(count[1]);
  const dense = table('static const uint16_t ts_parse_table[', 'ts_parse_table');
  const small = table('static const uint16_t ts_small_parse_table[]', 'ts_small_parse_table');
  const map = table('static const uint32_t ts_small_parse_table_map[]', 'ts_small_parse_table_map');

  const block = parserC.slice(dense.start, dense.end);
  const heads = [...block.matchAll(/\n  \[STATE\((\d+)\)\] = \{/g)];
  if (heads.length !== large) fail(`${heads.length} rows in the parse table, and LARGE_STATE_COUNT is ${large}`);
  heads.forEach((head, i) => {
    if (Number(head[1]) !== i) fail(`row ${i} of the parse table is of state ${head[1]}`);
  });
  // A row or an entry the shift below does not recognise would keep its old offset, and the table would still compile.
  const smallRows = [...parserC.slice(small.body, small.end).matchAll(/^  \[(\d+)\] = \d+,$/gm)];
  const smallMap = [...parserC.slice(map.body, map.end).matchAll(/^  \[SMALL_STATE\((\d+)\)\] = (\d+),$/gm)];
  const smallStates = Number(states[1]) - large;
  if (smallRows.length !== smallStates || smallMap.length !== smallStates) {
    fail(`${smallRows.length} rows in the small parse table, ${smallMap.length} in its map, and ${smallStates} states`);
  }
  smallMap.forEach((entry, i) => {
    if (Number(entry[1]) !== large + i || entry[2] !== smallRows[i]![1]) fail(`state ${large + i} does not point at its row of the small parse table`);
  });
  if (large <= DENSE_ROWS_KEPT) return parserC;

  const rows: string[] = [];
  const rowMap: string[] = [];
  let words = 0;
  for (let state = DENSE_ROWS_KEPT; state < large; state++) {
    const from = heads[state]!.index + heads[state]![0].length;
    const row = block.slice(from, heads[state + 1]?.index ?? block.length);
    const groups = new Map<string, string[]>();
    const rest = row.replace(/\[(\w+)\] = ((?:ACTIONS|STATE)\(\d+\)),/g, (_, symbol: string, value: string) => {
      const symbols = groups.get(value);
      if (symbols === undefined) groups.set(value, [symbol]);
      else symbols.push(symbol);
      return '';
    });
    if (rest.replace(/\s+/g, '') !== '},') fail(`row ${state} of the parse table holds an entry that is neither ACTIONS nor STATE`);
    const bySize = [...groups].sort((a, b) => b[1].length - a[1].length);
    rowMap.push(`  [SMALL_STATE(${state})] = ${words},`);
    rows.push(`  [${words}] = ${bySize.length},\n${bySize.map(([value, symbols]) => `    ${value}, ${symbols.length}, ${symbols.join(', ')},`).join('\n')}`);
    words += 1 + bySize.reduce((n, [, symbols]) => n + 2 + symbols.length, 0);
  }

  const oldRows = parserC.slice(small.body, small.end).replace(/^  \[(\d+)\] = /gm, (_, at: string) => `  [${Number(at) + words}] = `);
  const oldMap = parserC.slice(map.body, map.end).replace(/\] = (\d+),/g, (_, at: string) => `] = ${Number(at) + words},`);
  const replaced = [
    { from: dense.start, to: dense.end, text: block.slice(0, heads[DENSE_ROWS_KEPT]!.index) },
    { from: small.body, to: small.end, text: `${rows.join('\n')}\n${oldRows}` },
    { from: map.body, to: map.end, text: `${rowMap.join('\n')}\n${oldMap}` },
  ].sort((a, b) => a.from - b.from);
  let out = '';
  let done = 0;
  for (const piece of replaced) {
    out += parserC.slice(done, piece.from) + piece.text;
    done = piece.to;
  }
  return (out + parserC.slice(done)).replace(count[0], `#define LARGE_STATE_COUNT ${DENSE_ROWS_KEPT}`);
}

// The generator writes these lines above a lexer of more than 300 states. Its version decides the last one, and the parser.c of a pin may come from an older version.
const OPTIMIZER_OFF = /#ifdef _MSC_VER\n#pragma optimize\("", off\)\n#elif defined\(__clang__\)\n#pragma clang optimize off\n#elif defined\(__GNUC__\)\n#pragma GCC optimize \("O0"(?:, "jump-tables")?\)\n#endif\n\n/;

export function optimizeLexer(parserC: string, language: string): string {
  const optimized = parserC.replace(OPTIMIZER_OFF, '');
  if (optimized === parserC || /#pragma [^\n]*optimize/.test(optimized)) {
    throw new Error(`grammar ${language}: optimizedLexer does not find in this parser.c the lines with which tree-sitter turns the optimizer off, or finds more than those. tree-sitter writes them for a lexer of more than 300 states alone: take the field out of the pin where there are none.`);
  }
  return optimized;
}

function buildFromSource(pin: GrammarPin, source: Extract<GrammarPin['source'], { kind: 'source' }>, cli: string, patchesRoot: string): { wasm: Buffer; nodeTypes: Buffer } {
  const work = mkdtempSync(path.join(os.tmpdir(), 'runes-grammar-'));
  try {
    const repoDir = path.join(work, 'repo');
    checkout(repoDir, pin.repo!, pin.commit!);
    for (const patch of source.patches ?? []) git(repoDir, ['apply', path.join(patchesRoot, patch)]);
    for (const dep of source.deps ?? []) checkout(path.join(repoDir, dep.path), dep.repo, dep.commit);
    const grammarDir = path.join(repoDir, source.dir);
    if (source.generate) execFileSync(cli, ['generate'], { cwd: grammarDir, stdio: ['ignore', 'ignore', 'inherit'] });
    const parserC = path.join(grammarDir, 'src', 'parser.c');
    if (source.sparseTable) writeFileSync(parserC, sparseParseTable(readFileSync(parserC, 'utf8'), pin.language));
    if (source.optimizedLexer) writeFileSync(parserC, optimizeLexer(readFileSync(parserC, 'utf8'), pin.language));
    const out = path.join(work, 'out.wasm');
    execFileSync(cli, ['build', '--wasm', '-o', out, grammarDir], { cwd: repoDir, stdio: ['ignore', 'ignore', 'inherit'] });
    return { wasm: readFileSync(out), nodeTypes: readFileSync(path.join(grammarDir, 'src', 'node-types.json')) };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function requestedPins(manifest: GrammarManifest, only: readonly string[] | undefined): readonly GrammarPin[] {
  if (only === undefined) return manifest.grammars;
  const { pins, unknown } = pinsOfIds(manifest, only);
  if (unknown.length > 0) throw new Error(`the grammar manifest pins no grammar for: ${unknown.join(', ')}`);
  return pins;
}

const rawNodeTypesUrl = (pin: GrammarPin): string => `https://raw.githubusercontent.com/${pin.repo!.replace(/^https:\/\/github\.com\//, '')}/${pin.commit!}/src/node-types.json`;

/**
 * Builds (or fetches, or copies) the pinned grammars into `outDir`, verified by sha256. The sources are tried in order: the files already in `outDir`, the files the package ships, then by the pin's kind the installed npm package, or the cache and then a download or a source build. Every requested grammar is materialized before anything is written, so a failing pin leaves no partial set behind. A grammar whose two files already sit in `outDir` with the pinned bytes is left as it is.
 */
export async function buildGrammars(options: BuildGrammarsOptions): Promise<BuiltGrammar[]> {
  const manifest = options.manifest ?? loadGrammarManifest();
  const log = options.log ?? ((): void => {});
  const cacheDir = options.cacheDir ?? process.env.RUNES_GRAMMAR_CACHE ?? path.join(os.homedir(), '.cache', 'runes', 'grammars');
  const shippedDir = options.shippedDir ?? shippedGrammarFilesDir();
  const patchesRoot = options.patchesRoot ?? shippedGrammarsDir();
  const resolveFrom = path.resolve(options.resolveFrom ?? process.cwd());
  const pins = requestedPins(manifest, options.only);
  let cli: string | undefined;
  const outputs: Array<{ pin: GrammarPin; wasm: Buffer; nodeTypes: Buffer; from: BuiltGrammar['from'] }> = [];

  for (const pin of pins) {
    const what = (file: string): string => `${pin.language} (${file})`;
    const outWasm = path.join(options.outDir, pin.wasmFile);
    const outTypes = path.join(options.outDir, syntaxNodeTypesFile(pin.wasmFile));
    const inOut = { wasm: readVerified(outWasm, pin.sha256.wasm), nodeTypes: readVerified(outTypes, pin.sha256.nodeTypes) };
    if (inOut.wasm && inOut.nodeTypes && !options.rebuild) {
      outputs.push({ pin, wasm: inOut.wasm, nodeTypes: inOut.nodeTypes, from: 'out' });
      continue;
    }
    const damaged: string[] = [];
    if (!options.rebuild) {
      const shipped = { wasm: readShipped(path.join(shippedDir, pin.wasmFile), pin.sha256.wasm, log, damaged), nodeTypes: readShipped(path.join(shippedDir, syntaxNodeTypesFile(pin.wasmFile)), pin.sha256.nodeTypes, log, damaged) };
      if (shipped.wasm && shipped.nodeTypes) { outputs.push({ pin, wasm: shipped.wasm, nodeTypes: shipped.nodeTypes, from: 'shipped' }); continue; }
    }
    const fail: (message: string) => never = (message) => {
      throw new Error(damaged.length === 0 ? message : `${message} The package ships this grammar, but ${damaged.join(' and ')} does not match its pin and was passed over: reinstall the package.`);
    };
    const src = pin.source;
    if (src.kind === 'npm') {
      const found = findInstalledPackage(resolveFrom, src.package);
      if (found === undefined) fail(`grammar ${pin.language}: the npm package ${src.package}@${src.version} is not installed where it is resolved from (${resolveFrom}).`);
      const installed = found.version;
      if (installed !== src.version) fail(`grammar ${pin.language}: ${src.package}@${installed} is installed, but its pin is ${src.version}. A 0.x grammar minor can rename or restructure node types, so a bump is reviewed, not taken silently.`);
      const dir = found.dir;
      outputs.push({
        pin,
        wasm: verifyPinned(what('wasm'), readFileSync(path.join(dir, src.wasmPath)), pin.sha256.wasm),
        nodeTypes: verifyPinned(what('node-types.json'), readFileSync(path.join(dir, src.nodeTypesPath)), pin.sha256.nodeTypes),
        from: 'npm',
      });
      continue;
    }
    if (!options.rebuild) {
      const wasm = readCache(cacheDir, pin.sha256.wasm, log);
      const nodeTypes = readCache(cacheDir, pin.sha256.nodeTypes, log);
      if (wasm && nodeTypes) { outputs.push({ pin, wasm, nodeTypes, from: 'cache' }); continue; }
    }
    if (options.offline) fail(`grammar ${pin.language} is not in the cache (${cacheDir}) and offline mode forbids fetching or building it.`);
    let files: { wasm: Buffer; nodeTypes: Buffer };
    let from: BuiltGrammar['from'];
    if (src.kind === 'github-release') {
      log(`downloading ${pin.language} ${pin.version ?? ''} from ${src.url}`);
      files = { wasm: await download(src.url), nodeTypes: await download(rawNodeTypesUrl(pin)) };
      from = 'download';
    } else {
      if ((options.platform ?? process.platform) === 'win32') fail(WIN32_SOURCE_BUILD(pin.language, manifest.cli.version, cacheDir));
      cli ??= treeSitterCli(resolveFrom, manifest.cli.version);
      log(`building ${pin.language} from ${pin.repo} at ${pin.commit} with tree-sitter-cli ${manifest.cli.version}`);
      files = buildFromSource(pin, src, cli, patchesRoot);
      from = 'source';
    }
    verifyPinned(what('wasm'), files.wasm, pin.sha256.wasm);
    verifyPinned(what('node-types.json'), files.nodeTypes, pin.sha256.nodeTypes);
    writeAtomicFile(path.join(cacheDir, pin.sha256.wasm), files.wasm);
    writeAtomicFile(path.join(cacheDir, pin.sha256.nodeTypes), files.nodeTypes);
    outputs.push({ pin, ...files, from });
  }

  for (const o of outputs) {
    if (o.from === 'out') continue;
    writeAtomicFile(path.join(options.outDir, o.pin.wasmFile), o.wasm);
    writeAtomicFile(path.join(options.outDir, syntaxNodeTypesFile(o.pin.wasmFile)), o.nodeTypes);
  }
  log(`${outputs.length} pinned grammars in ${options.outDir} (wasm + node-types.json, sha256-verified)`);
  return outputs.map((o) => ({ language: o.pin.language, wasmFile: o.pin.wasmFile, from: o.from }));
}

export interface GrammarFileProblem {
  language: string;
  file: string;
  problem: 'missing' | 'mismatch';
  expected: string;
  actual?: string;
}

/**
 * Checks grammar files a consumer ships or loads against the manifest: every requested pin's WASM and node-types.json must exist in `dir` with the pinned sha256. Returns the problems; an empty list means the directory holds exactly the pinned bytes. An id in `only` that `buildGrammars` would refuse is an error here too.
 */
export function verifyGrammarFiles(dir: string, options: { only?: readonly string[]; manifest?: GrammarManifest } = {}): GrammarFileProblem[] {
  const manifest = options.manifest ?? loadGrammarManifest();
  const problems: GrammarFileProblem[] = [];
  for (const pin of requestedPins(manifest, options.only)) {
    for (const [file, expected] of [[pin.wasmFile, pin.sha256.wasm], [syntaxNodeTypesFile(pin.wasmFile), pin.sha256.nodeTypes]] as const) {
      const p = path.join(dir, file);
      if (!existsSync(p)) { problems.push({ language: pin.language, file, problem: 'missing', expected }); continue; }
      const actual = sha256(readFileSync(p));
      if (actual !== expected) problems.push({ language: pin.language, file, problem: 'mismatch', expected, actual });
    }
  }
  return problems;
}
