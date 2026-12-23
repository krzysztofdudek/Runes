import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { reportUnreadable, type DiagnosticSink } from '../diagnostics.mjs';
import { BUNDLER_CONFIG_FILES, makeAliasTable, readBundlerAliases, readViteLoadPaths, viteMovesRoot, type AliasAnswer, type AliasEntry, type AliasTable } from './bundler-alias.mjs';
import { joinUnder, matchPattern, parseJsoncAt, type TsResolveDeps } from './typescript-resolve.mjs';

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
/** A tool, as far as it decides from which file an address of a Sass sheet counts. `-mapped`: it goes by Sass's source map, as `resolve-url-loader` does. */
type SheetTool = 'vite' | 'webpack' | 'webpack-mapped' | 'next-mapped' | 'angular' | 'angular-mapped';
/** Their configurations. Next.js reads no `next.config.cjs`. */
const SHEET_TOOL_FILES: ReadonlyArray<readonly [string, (text: string) => SheetTool]> = [
  ...BUNDLER_CONFIG_FILES.flatMap(([name, kind]) => (kind === 'babel' ? [] : [[name, (text: string) => (kind === 'webpack' && text.includes('resolve-url') ? 'webpack-mapped' : kind)] as const])),
  ...['js', 'mjs', 'ts', 'mts'].map((ext) => [`next.config.${ext}`, () => 'next-mapped'] as const),
  // The older builder of Angular is webpack with resolve-url-loader.
  ['angular.json', (text) => (/:(?:application|browser-esbuild)"/.test(text) && !/:(?:webpack-)?browser"/.test(text) ? 'angular' : 'angular-mapped')],
];
/** The tools that move an address of each form back to the partial it stands in (asked of Vite 8.4.5, Next.js 16 with webpack and with Turbopack, and Angular 21). */
const MOVED: Readonly<Record<string, readonly SheetTool[]>> = {
  url: ['vite', 'next-mapped', 'angular', 'angular-mapped'],
  'url-nested': ['vite', 'next-mapped', 'angular-mapped'],
  'url-value': ['vite', 'angular'],
  'url-value-nested': ['vite'],
  'style-import-css': ['vite'],
};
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

/** What one folder says about where Sass searches. */
interface LoadPathSources {
  vite: Array<string[] | 'unknown'>;
  /** The projects of an `angular.json`, each with its `root` and its `includePaths`; `'unknown'` when the file does not parse. */
  angular: Array<{ root: string; paths?: string[] | 'unknown' }> | 'unknown';
  rails?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const member = (value: unknown, ...keys: string[]): unknown => keys.reduce((at, key) => (isRecord(at) ? at[key] : undefined), value);

function angularProjects(text: string | undefined, dir: string, file: string, report: DiagnosticSink | undefined): LoadPathSources['angular'] {
  const { value, failure } = text === undefined ? { value: undefined, failure: {} } : parseJsoncAt(text, report !== undefined);
  if (value === undefined) {
    if (report !== undefined) reportUnreadable(report, file, failure ?? {}, 'its includePaths are not read');
    return 'unknown';
  }
  const projects = member(value, 'projects');
  return (isRecord(projects) ? Object.values(projects) : []).flatMap((project) => {
    const root = joinUnder(dir, typeof member(project, 'root') === 'string' ? (member(project, 'root') as string) : '');
    if (root === undefined) return [];
    const build = member(project, 'architect', 'build') ?? member(project, 'targets', 'build');
    const written = member(build, 'options', 'stylePreprocessorOptions', 'includePaths');
    if (written === undefined) return [{ root }];
    const paths = Array.isArray(written) ? written.map((entry) => (typeof entry === 'string' && !entry.startsWith('/') ? joinUnder(dir, entry) : undefined)) : [undefined];
    return [{ root, paths: paths.every((entry): entry is string => entry !== undefined) ? paths.map((entry) => entry.replace(/\/$/, '')) : ('unknown' as const) }];
  });
}

/** The lists of `includePaths` that govern a sheet: those of the project whose `root` holds it, the longest `root` when several do. */
function angularLists(projects: LoadPathSources['angular'], fromFile: string): Array<string[] | 'unknown'> {
  if (projects === 'unknown') return ['unknown'];
  const holding = projects.filter(({ root }) => root === '' || fromFile.startsWith(`${root.replace(/\/$/, '')}/`));
  const longest = Math.max(0, ...holding.map(({ root }) => root.replace(/\/$/, '').length));
  return holding.flatMap(({ root, paths }) => (root.replace(/\/$/, '').length === longest && paths !== undefined ? [paths] : []));
}

export function makeStyleProject(files: FileSource, packages: TsResolveDeps, report?: DiagnosticSink): StyleProject {
  // A Vite configuration says both what the aliases are and where Sass searches.
  const configurations = new Map<string, string | undefined>();
  const configurationText = (file: string): string | undefined => {
    if (!configurations.has(file)) configurations.set(file, files.read(file));
    return configurations.get(file);
  };
  const sources = new Map<string, LoadPathSources>();
  const sourcesAt = (dir: string): LoadPathSources => {
    let found = sources.get(dir);
    if (found !== undefined) return found;
    const vite = TOOL_FILES.flatMap(([name, kind]) => {
      const file = joinRel(dir, name);
      return kind === 'vite' && files.isFile(file) ? readViteLoadPaths(configurationText(file) ?? '', dir) : [];
    });
    const workspace = joinRel(dir, 'angular.json');
    const stylesheets = joinRel(dir, 'app/assets/stylesheets');
    found = {
      vite,
      angular: files.isFile(workspace) ? angularProjects(configurationText(workspace), dir, workspace, report) : [],
      ...(files.isFile(joinRel(dir, 'Gemfile')) && files.isDirectory(stylesheets) ? { rails: stylesheets } : {}),
    };
    sources.set(dir, found);
    return found;
  };
  const loadPathsByFolder = new Map<string, StyleSettings['loadPaths']>();
  const loadPathsFor = (fromFile: string): StyleSettings['loadPaths'] => {
    const folder = path.posix.dirname(fromFile);
    let lists = loadPathsByFolder.get(folder);
    if (lists !== undefined) return lists;
    for (let dir = folder; ; dir = path.posix.dirname(dir)) {
      if (dir === '.') dir = '';
      const { vite, angular, rails } = sourcesAt(dir);
      lists = [...vite, ...angularLists(angular, fromFile), ...(rails === undefined ? [] : [[rails]])];
      if (lists.length > 0 || dir === '') break;
    }
    loadPathsByFolder.set(folder, lists);
    return lists;
  };

  const toolsFor = nearest<Tools>((dir) => {
    const lists = new Map<StyleTool, Array<AliasEntry[] | 'unknown'>>();
    let movesRoot = false;
    for (const [name, kind] of TOOL_FILES) {
      const file = joinRel(dir, name);
      if (!files.isFile(file)) continue;
      const tool = kind as StyleTool;
      const own = lists.get(tool) ?? [];
      lists.set(tool, own);
      const text = configurationText(file);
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

  /** The tools of the nearest folder that configures any. */
  const sheetToolsFor = nearest<readonly SheetTool[]>((dir) => {
    const found = SHEET_TOOL_FILES.flatMap(([name, toolOf]) => {
      const file = joinRel(dir, name);
      return files.isFile(file) ? [toolOf(configurationText(file) ?? '')] : [];
    });
    return found.length === 0 ? undefined : found;
  });
  const ownFolder = (fromFile: string, callForm: string): boolean => {
    const tools = sheetToolsFor(fromFile);
    // Sass maps a value that is an argument, a variable or a result of a function to another file even where the sheet is compiled by itself.
    if (!PARTIAL.test(fromFile)) return !callForm.startsWith('url-value') || tools?.some((tool) => tool.endsWith('-mapped')) !== true;
    const movers = MOVED[callForm];
    return movers !== undefined && tools?.every((tool) => movers.includes(tool)) === true && !onViteLoadPath(fromFile);
  };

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

  /** Vite moves back the addresses of the files its own importer resolves, and Sass alone reads a load path: a partial there may be read from the starting sheet. */
  const viteLoadPathsFor = nearest<LoadPathSources['vite']>((dir) => {
    const { vite } = sourcesAt(dir);
    return vite.length > 0 ? vite : undefined;
  });
  const onViteLoadPath = (fromFile: string): boolean => (viteLoadPathsFor(fromFile) ?? []).some((list) => list === 'unknown' || list.some((folder) => folder === '' || fromFile.startsWith(`${folder}/`)));

  return {
    settingsFor: (fromFile) => {
      const tools = toolsFor(fromFile);
      return {
        bundler: tools?.bundler,
        alias: (specifier, tool) => (tools === undefined ? tsPaths(specifier, fromFile) : ((tool && tools.byTool.get(tool)) ?? tools.table).lookup(specifier)),
        // Asked by Sass alone: a `.css` address pays nothing for it.
        get loadPaths() {
          return loadPathsFor(fromFile);
        },
        postcssPaths: postcssFor(fromFile) === true,
      };
    },
    // Sass moves no address. A sheet that can be compiled by itself is read from its own folder; a partial only where every tool moves the address back.
    readFromOwnFolder: ({ fromFile, language, callForm }) => language !== 'scss' || !fromFile.endsWith('.scss') || ownFolder(fromFile, callForm),
  };
}
