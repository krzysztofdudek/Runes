/**
 * The grammar manifest: exact pins for the tree-sitter runtime, the tree-sitter CLI that builds grammars from source, and each grammar, with the sha256 of the built WASM and its node-types.json. Runes keeps the recipe and the pins, never the grammar bytes. The JSON Schema in grammars/manifest.schema.json describes the same shape for editors; this validator is what tests and consumers run, because Runes has no runtime dependencies to run a schema engine with.
 */

export const GRAMMAR_MANIFEST_SCHEMA = 'runes-grammars/1';

/**
 * Where a grammar's two files come from.
 *
 * - `npm`: the prebuilt WASM and node-types.json inside an npm package, exactly as published. The installed package version must equal `version`.
 * - `github-release`: a WASM asset of an upstream GitHub release that never reached npm, downloaded from `url`. node-types.json is read from the pin's `repo` at its `commit`.
 * - `source`: built from the pin's `repo` at its `commit` with the manifest's tree-sitter CLI. `dir` is the grammar directory inside the repository; `generate` regenerates parser.c from grammar.js first (needed when patches change the grammar); `sparseTable`, only with `generate`, moves every row of the parse table but the first two into the sparse form in that parser.c, which keeps the trees and makes the WASM smaller and parsing slower; `optimizedLexer` takes out of parser.c, generated or not, the lines with which tree-sitter turns the compiler's optimizer off for a large lexer, which keeps the trees and spares V8 hundreds of MiB when it optimizes the lexer; `patches` are applied in order, as paths relative to grammars/; `deps` are other grammar repositories checked out at a pinned commit under `path` (a grammar.js that `require`s another one).
 */
export type GrammarSource =
  | { kind: 'npm'; package: string; version: string; wasmPath: string; nodeTypesPath: string }
  | { kind: 'github-release'; url: string }
  | { kind: 'source'; dir: string; generate: boolean; sparseTable?: boolean; optimizedLexer?: boolean; patches?: string[]; deps?: Array<{ path: string; repo: string; commit: string }> };

export interface GrammarPin {
  /** Language id, unique in the manifest. */
  language: string;
  /** File name the grammar is written under and the parser loads, unique in the manifest. Its node-types.json is written beside it as `<name>.node-types.json`. */
  wasmFile: string;
  /** Upstream repository. Required for `github-release` and `source`. */
  repo?: string;
  /** 40-hex commit of `repo` the WASM was built from (the release tag's commit for a release). Required for `github-release` and `source`. */
  commit?: string;
  /** Human-readable version: the release, or which unreleased commit it is. */
  version?: string;
  /** The tree-sitter CLI that produced the WASM: exact (and equal to the manifest's `cli.version`) for source builds, the upstream's declared range for prebuilt ones. */
  cli?: string;
  /** Parser ABI the loaded language reports. */
  abi?: number;
  source: GrammarSource;
  sha256: { wasm: string; nodeTypes: string };
  /** Why this pin is what it is, when that is not obvious from the fields. */
  note?: string;
  /** The licence of the grammar: an SPDX expression, and the file with its text as a path under `licenses/` in grammars/. */
  license?: { spdx: string; file: string };
}

export interface GrammarManifest {
  schema: typeof GRAMMAR_MANIFEST_SCHEMA;
  /** The runtime every consumer must load, at exactly this version, with the sha256 of its `web-tree-sitter.wasm`: the version names the release, the hash proves the engine bytes. */
  runtime: { package: 'web-tree-sitter'; version: string; wasmSha256: string };
  /** The tree-sitter CLI every `source` grammar is built with, at exactly this version. */
  cli: { package: 'tree-sitter-cli'; version: string };
  grammars: GrammarPin[];
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const COMMIT = /^[0-9a-f]{40}$/;
const LANGUAGE = /^[a-z][a-z0-9_-]*$/;
const WASM_FILE = /^[A-Za-z0-9_.-]+\.wasm$/;
const PATCH = /^patches\/[A-Za-z0-9_.-]+\.patch$/;
const LICENSE_FILE = /^(?!.*(^|\/)\.\.(\/|$))licenses\/[A-Za-z0-9_./@-]+$/;
const HTTPS = /^https:\/\/\S+$/;
const REL_PATH = /^(?!\/)(?!.*(^|\/)\.\.(\/|$))[A-Za-z0-9_./@-]+$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function onlyKeys(o: Obj, allowed: string[], where: string, errors: string[]): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) errors.push(`${where}: unknown key '${k}'`);
}

function exactPin(o: unknown, pkg: string, where: string, errors: string[], extraKeys: string[] = []): void {
  if (!isObj(o)) { errors.push(`${where}: missing`); return; }
  onlyKeys(o, ['package', 'version', ...extraKeys], where, errors);
  if (o.package !== pkg) errors.push(`${where}.package: expected '${pkg}'`);
  if (typeof o.version !== 'string' || !EXACT_VERSION.test(o.version)) errors.push(`${where}.version: expected an exact version`);
}

/** Returns every problem with a parsed manifest; an empty list means it is valid. */
export function validateGrammarManifest(value: unknown): string[] {
  const errors: string[] = [];
  if (!isObj(value)) return ['manifest: not an object'];
  onlyKeys(value, ['$schema', 'schema', 'runtime', 'cli', 'grammars'], 'manifest', errors);
  if (value.schema !== GRAMMAR_MANIFEST_SCHEMA) errors.push(`manifest.schema: expected '${GRAMMAR_MANIFEST_SCHEMA}'`);
  exactPin(value.runtime, 'web-tree-sitter', 'manifest.runtime', errors, ['wasmSha256']);
  if (isObj(value.runtime) && (typeof value.runtime.wasmSha256 !== 'string' || !SHA256.test(value.runtime.wasmSha256))) errors.push('manifest.runtime.wasmSha256: expected 64 lower-case hex');
  exactPin(value.cli, 'tree-sitter-cli', 'manifest.cli', errors);
  const cliVersion = isObj(value.cli) ? value.cli.version : undefined;

  if (!Array.isArray(value.grammars)) {
    errors.push('manifest.grammars: expected an array');
    return errors;
  }
  const languages = new Set<string>();
  const files = new Set<string>();
  value.grammars.forEach((g: unknown, i: number) => {
    const at = `manifest.grammars[${i}]`;
    if (!isObj(g)) { errors.push(`${at}: not an object`); return; }
    onlyKeys(g, ['language', 'wasmFile', 'repo', 'commit', 'version', 'cli', 'abi', 'source', 'sha256', 'note', 'license'], at, errors);
    if (typeof g.language !== 'string' || !LANGUAGE.test(g.language)) errors.push(`${at}.language: invalid`);
    else if (languages.has(g.language)) errors.push(`${at}.language: duplicate '${g.language}'`);
    else languages.add(g.language);
    if (typeof g.wasmFile !== 'string' || !WASM_FILE.test(g.wasmFile)) errors.push(`${at}.wasmFile: invalid`);
    else if (files.has(g.wasmFile)) errors.push(`${at}.wasmFile: duplicate '${g.wasmFile}'`);
    else files.add(g.wasmFile);
    if (g.repo !== undefined && (typeof g.repo !== 'string' || !HTTPS.test(g.repo))) errors.push(`${at}.repo: expected an https URL`);
    if (g.commit !== undefined && (typeof g.commit !== 'string' || !COMMIT.test(g.commit))) errors.push(`${at}.commit: expected a full 40-hex commit`);
    for (const k of ['version', 'cli', 'note'] as const) if (g[k] !== undefined && !isStr(g[k])) errors.push(`${at}.${k}: expected a string`);
    if (g.abi !== undefined && (typeof g.abi !== 'number' || !Number.isInteger(g.abi))) errors.push(`${at}.abi: expected an integer`);

    const s = g.source;
    if (!isObj(s)) errors.push(`${at}.source: missing`);
    else if (s.kind === 'npm') {
      onlyKeys(s, ['kind', 'package', 'version', 'wasmPath', 'nodeTypesPath'], `${at}.source`, errors);
      if (!isStr(s.package)) errors.push(`${at}.source.package: missing`);
      if (typeof s.version !== 'string' || !EXACT_VERSION.test(s.version)) errors.push(`${at}.source.version: expected an exact version`);
      if (typeof s.wasmPath !== 'string' || !REL_PATH.test(s.wasmPath)) errors.push(`${at}.source.wasmPath: expected a relative path inside the package`);
      if (typeof s.nodeTypesPath !== 'string' || !REL_PATH.test(s.nodeTypesPath)) errors.push(`${at}.source.nodeTypesPath: expected a relative path inside the package`);
    } else if (s.kind === 'github-release') {
      onlyKeys(s, ['kind', 'url'], `${at}.source`, errors);
      if (typeof s.url !== 'string' || !HTTPS.test(s.url)) errors.push(`${at}.source.url: expected an https URL`);
      if (g.repo === undefined) errors.push(`${at}.repo: required for a github-release source (node-types.json is read from it)`);
      if (g.commit === undefined) errors.push(`${at}.commit: required for a github-release source`);
    } else if (s.kind === 'source') {
      onlyKeys(s, ['kind', 'dir', 'generate', 'sparseTable', 'optimizedLexer', 'patches', 'deps'], `${at}.source`, errors);
      if (typeof s.dir !== 'string' || !REL_PATH.test(s.dir)) errors.push(`${at}.source.dir: expected a relative path inside the repository`);
      if (typeof s.generate !== 'boolean') errors.push(`${at}.source.generate: expected a boolean`);
      if (s.sparseTable !== undefined && typeof s.sparseTable !== 'boolean') errors.push(`${at}.source.sparseTable: expected a boolean`);
      else if (s.sparseTable === true && s.generate !== true) errors.push(`${at}.source.sparseTable: needs generate, which writes the parser.c it changes`);
      if (s.optimizedLexer !== undefined && typeof s.optimizedLexer !== 'boolean') errors.push(`${at}.source.optimizedLexer: expected a boolean`);
      if (g.repo === undefined) errors.push(`${at}.repo: required for a source build`);
      if (g.commit === undefined) errors.push(`${at}.commit: required for a source build`);
      if (g.cli !== cliVersion) errors.push(`${at}.cli: a source build must name the manifest's cli.version (${String(cliVersion)})`);
      if (s.patches !== undefined) {
        if (!Array.isArray(s.patches)) errors.push(`${at}.source.patches: expected an array`);
        else s.patches.forEach((p: unknown, j: number) => {
          if (typeof p !== 'string' || !PATCH.test(p)) errors.push(`${at}.source.patches[${j}]: expected patches/<name>.patch`);
        });
      }
      if (s.deps !== undefined) {
        if (!Array.isArray(s.deps)) errors.push(`${at}.source.deps: expected an array`);
        else s.deps.forEach((d: unknown, j: number) => {
          const dat = `${at}.source.deps[${j}]`;
          if (!isObj(d)) { errors.push(`${dat}: not an object`); return; }
          onlyKeys(d, ['path', 'repo', 'commit'], dat, errors);
          if (typeof d.path !== 'string' || !REL_PATH.test(d.path)) errors.push(`${dat}.path: expected a relative path`);
          if (typeof d.repo !== 'string' || !HTTPS.test(d.repo)) errors.push(`${dat}.repo: expected an https URL`);
          if (typeof d.commit !== 'string' || !COMMIT.test(d.commit)) errors.push(`${dat}.commit: expected a full 40-hex commit`);
        });
      }
    } else errors.push(`${at}.source.kind: expected npm, github-release or source`);

    const l = g.license;
    if (l !== undefined) {
      if (!isObj(l)) errors.push(`${at}.license: expected spdx and file`);
      else {
        onlyKeys(l, ['spdx', 'file'], `${at}.license`, errors);
        if (!isStr(l.spdx)) errors.push(`${at}.license.spdx: missing`);
        if (typeof l.file !== 'string' || !LICENSE_FILE.test(l.file)) errors.push(`${at}.license.file: expected a path under licenses/`);
      }
    }

    const h = g.sha256;
    if (!isObj(h)) errors.push(`${at}.sha256: missing`);
    else {
      onlyKeys(h, ['wasm', 'nodeTypes'], `${at}.sha256`, errors);
      if (typeof h.wasm !== 'string' || !SHA256.test(h.wasm)) errors.push(`${at}.sha256.wasm: expected 64 lower-case hex`);
      if (typeof h.nodeTypes !== 'string' || !SHA256.test(h.nodeTypes)) errors.push(`${at}.sha256.nodeTypes: expected 64 lower-case hex`);
    }
  });
  return errors;
}

/** Parses and validates manifest text; throws with every problem listed. */
export function parseGrammarManifest(text: string): GrammarManifest {
  const value: unknown = JSON.parse(text);
  const errors = validateGrammarManifest(value);
  if (errors.length > 0) throw new Error(`invalid grammar manifest:\n${errors.join('\n')}`);
  return value as GrammarManifest;
}

/** The node-types.json file name written beside a grammar's WASM: `tree-sitter-go.wasm` gives `tree-sitter-go.node-types.json`. */
export function syntaxNodeTypesFile(wasmFile: string): string {
  return wasmFile.replace(/\.wasm$/, '.node-types.json');
}
