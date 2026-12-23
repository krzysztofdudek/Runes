import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import type { DiagnosticSink } from '../diagnostics.mjs';
import { BUNDLER_CONFIG_FILES, makeAliasTable, readBundlerAliases, viteMovesRoot, type AliasAnswer, type AliasEntry, type AliasTable } from './bundler-alias.mjs';
import { joinUnder, matchPattern, type TsResolveDeps } from './typescript-resolve.mjs';

export type StyleTool = 'vite' | 'webpack';

/** The settings that govern one stylesheet. */
export interface StyleSettings {
  /** The nearest folder at or above the sheet that holds a Vite or webpack configuration, and whose they are. `/` and `~/` start there. undefined: there is none, and only then the `paths` of a tsconfig apply. */
  bundler?: {
    dir: string;
    tools: readonly StyleTool[];
    /** Whether a Vite configuration sets `root` or `publicDir`, so that `/` and `~/` start in a place Runes does not follow. */
    movesRoot: boolean;
  };
  /** What the aliases of that folder make of an address as it is written; with `tool`, those of its configuration alone. undefined: none takes it. `unknown`: one that cannot be read may take it, or two disagree. */
  alias(specifier: string, tool?: StyleTool): AliasAnswer | undefined;
  /** The folders Sass searches, in order, one list for each configuration of the nearest folder that sets any; `'unknown'` for a list that cannot be read. */
  loadPaths: ReadonlyArray<readonly string[] | 'unknown'>;
  /** Whether a PostCSS configuration gives `postcss-import` a `path` or a `resolve`, so that a bare name may lead anywhere. */
  postcssPaths: boolean;
}

export interface StyleProject {
  settingsFor(fromFile: string): StyleSettings;
  /** Whether a relative address of this use is read from the folder of the file it stands in. false: a tool may read it from the sheet that loads this one, so the address is `unfollowed`. */
  readFromOwnFolder(use: { fromFile: string; language: string; callForm: string }): boolean;
}

const PARTIAL = /(?:^|\/)_[^/]*\.scss$/;
const TOOL_FILES = BUNDLER_CONFIG_FILES.filter(([, kind]) => kind !== 'babel');
const POSTCSS_FILES = ['postcss.config.js', 'postcss.config.cjs', 'postcss.config.mjs', 'postcss.config.ts', 'postcss.config.cts', 'postcss.config.mts', '.postcssrc', '.postcssrc.json', '.postcssrc.yml', '.postcssrc.yaml', '.postcssrc.js', '.postcssrc.cjs', '.postcssrc.mjs', '.postcssrc.ts'];
// Loose on purpose: a configuration read as giving a path where it gives none only turns `outside` into `unfollowed`.
const GIVES_PATH = /\b(?:path|resolve)["']?\s*:|[{,]\s*(?:path|resolve)\s*[,}]/;

interface Tools {
  bundler: NonNullable<StyleSettings['bundler']>;
  /** The aliases of every configuration together. */
  table: AliasTable;
  byTool: Map<StyleTool, AliasTable>;
}

/** The value `of` gives for the nearest folder at or above a file that has one, each folder asked once. */
function nearest<T>(of: (dir: string) => T | undefined): (fromFile: string) => T | undefined {
  const known = new Map<string, T | undefined>();
  return (fromFile) => {
    const passed: string[] = [];
    let dir = path.posix.dirname(fromFile);
    let found: T | undefined;
    for (;;) {
      if (dir === '.') dir = '';
      if (known.has(dir)) {
        found = known.get(dir);
        break;
      }
      passed.push(dir);
      found = of(dir);
      if (found !== undefined || dir === '') break;
      dir = path.posix.dirname(dir);
    }
    for (const at of passed) known.set(at, found);
    return found;
  };
}

export function makeStyleProject(files: FileSource, packages: TsResolveDeps, _report?: DiagnosticSink): StyleProject {
  const toolsFor = nearest<Tools>((dir) => {
    const lists = new Map<StyleTool, Array<AliasEntry[] | 'unknown'>>();
    let movesRoot = false;
    for (const [name, kind] of TOOL_FILES) {
      const file = joinRel(dir, name);
      if (!files.isFile(file)) continue;
      const tool = kind as StyleTool;
      const own = lists.get(tool) ?? [];
      lists.set(tool, own);
      const text = files.read(file);
      const read = text === undefined ? 'unknown' : readBundlerAliases(text, kind, dir);
      if (read === 'unknown') own.push('unknown');
      else own.push(...read);
      if (kind === 'vite') movesRoot ||= text === undefined || viteMovesRoot(text);
    }
    if (lists.size === 0) return undefined;
    const byTool = new Map([...lists].map(([tool, own]) => [tool, makeAliasTable(own)]));
    const table = byTool.size === 1 ? [...byTool.values()][0]! : makeAliasTable([...lists.values()].flat());
    return { bundler: { dir, tools: [...lists.keys()], movesRoot }, table, byTool };
  });

  const postcssFor = nearest<boolean>((dir) => {
    const texts: string[] = [];
    for (const name of POSTCSS_FILES) {
      const file = joinRel(dir, name);
      if (files.isFile(file)) texts.push(files.read(file) ?? '');
    }
    const manifest = packages.packageAt?.(dir)?.manifest as { postcss?: unknown } | undefined;
    if (manifest?.postcss !== undefined) texts.push(JSON.stringify(manifest.postcss));
    return texts.length === 0 ? undefined : texts.some((text) => /postcss-?import/i.test(text) && GIVES_PATH.test(text));
  });

  /** The `paths` of the tsconfig of a file, as an alias: the first substitution that is there. */
  const tsPaths = (specifier: string, fromFile: string): AliasAnswer | undefined => {
    const config = packages.tsconfigFor(fromFile);
    if (config === 'unknown') return { kind: 'unknown' };
    if (config?.paths === undefined) return undefined;
    const { base, map } = config.paths;
    const targets = (matchPattern(map, specifier) ?? []).flatMap((sub) => {
      const joined = sub.startsWith('/') ? joinUnder('', sub.slice(1)) : joinUnder(base, sub);
      return joined === undefined ? [] : [joined];
    });
    // The first that is there, as TypeScript, esbuild and webpack take it.
    const there = targets.find((target) => files.exists(target) || files.isFile(`${target}.css`));
    if (there !== undefined) return { kind: 'path', path: there };
    // A catch-all `*` hands what it does not find to the packages.
    const own = Object.keys(map).some((key) => key !== '*' && matchPattern({ [key]: [] }, specifier) !== undefined);
    return own && targets.length > 0 ? { kind: 'path', path: targets[0]! } : undefined;
  };

  return {
    settingsFor: (fromFile) => {
      const tools = toolsFor(fromFile);
      return {
        bundler: tools?.bundler,
        alias: (specifier, tool) => (tools === undefined ? tsPaths(specifier, fromFile) : ((tool && tools.byTool.get(tool)) ?? tools.table).lookup(specifier)),
        loadPaths: [],
        postcssPaths: postcssFor(fromFile) === true,
      };
    },
    readFromOwnFolder: ({ fromFile, language }) => language !== 'scss' || !PARTIAL.test(fromFile),
  };
}
