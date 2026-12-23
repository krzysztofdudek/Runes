import path from 'node:path';
import { joinRel } from '../file-view.mjs';
import { reportUnreadable } from '../diagnostics.mjs';
import { BUNDLER_CONFIG_FILES, makeAliasTable, readBundlerAliases, readViteLoadPaths, viteMovesRoot } from './bundler-alias.mjs';
import { joinUnder, matchPattern, parseJsoncAt } from './typescript-resolve.mjs';
const PARTIAL = /(?:^|\/)_[^/]*\.scss$/;
/** Their configurations. Next.js reads no `next.config.cjs`. */
const SHEET_TOOL_FILES = [
    ...BUNDLER_CONFIG_FILES.flatMap(([name, kind]) => (kind === 'babel' ? [] : [[name, (text) => (kind === 'webpack' && text.includes('resolve-url') ? 'webpack-mapped' : kind)]])),
    ...['js', 'mjs', 'ts', 'mts'].map((ext) => [`next.config.${ext}`, () => 'next-mapped']),
    // The older builder of Angular is webpack with resolve-url-loader.
    ['angular.json', (text) => (/:(?:application|browser-esbuild)"/.test(text) && !/:(?:webpack-)?browser"/.test(text) ? 'angular' : 'angular-mapped')],
];
/** The tools that move an address of each form back to the partial it stands in (asked of Vite 8.4.5, Next.js 16 with webpack and with Turbopack, and Angular 21). */
const MOVED = {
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
/** The value `of` gives for the nearest folder at or above a file that has one, each folder asked once. */
function nearest(of) {
    const known = new Map();
    return (fromFile) => {
        const passed = [];
        let dir = path.posix.dirname(fromFile);
        let found;
        for (;;) {
            if (dir === '.')
                dir = '';
            if (known.has(dir)) {
                found = known.get(dir);
                break;
            }
            passed.push(dir);
            found = of(dir);
            if (found !== undefined || dir === '')
                break;
            dir = path.posix.dirname(dir);
        }
        for (const at of passed)
            known.set(at, found);
        return found;
    };
}
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const member = (value, ...keys) => keys.reduce((at, key) => (isRecord(at) ? at[key] : undefined), value);
function angularProjects(text, dir, file, report) {
    const { value, failure } = text === undefined ? { value: undefined, failure: {} } : parseJsoncAt(text, report !== undefined);
    if (value === undefined) {
        if (report !== undefined)
            reportUnreadable(report, file, failure ?? {}, 'its includePaths are not read');
        return 'unknown';
    }
    const projects = member(value, 'projects');
    return (isRecord(projects) ? Object.values(projects) : []).flatMap((project) => {
        const root = joinUnder(dir, typeof member(project, 'root') === 'string' ? member(project, 'root') : '');
        if (root === undefined)
            return [];
        const build = member(project, 'architect', 'build') ?? member(project, 'targets', 'build');
        const written = member(build, 'options', 'stylePreprocessorOptions', 'includePaths');
        if (written === undefined)
            return [{ root }];
        const paths = Array.isArray(written) ? written.map((entry) => (typeof entry === 'string' && !entry.startsWith('/') ? joinUnder(dir, entry) : undefined)) : [undefined];
        return [{ root, paths: paths.every((entry) => entry !== undefined) ? paths.map((entry) => entry.replace(/\/$/, '')) : 'unknown' }];
    });
}
/** The lists of `includePaths` that govern a sheet: those of the project whose `root` holds it, the longest `root` when several do. */
function angularLists(projects, fromFile) {
    if (projects === 'unknown')
        return ['unknown'];
    const holding = projects.filter(({ root }) => root === '' || fromFile.startsWith(`${root.replace(/\/$/, '')}/`));
    const longest = Math.max(0, ...holding.map(({ root }) => root.replace(/\/$/, '').length));
    return holding.flatMap(({ root, paths }) => (root.replace(/\/$/, '').length === longest && paths !== undefined ? [paths] : []));
}
export function makeStyleProject(files, packages, report) {
    // A Vite configuration says both what the aliases are and where Sass searches.
    const configurations = new Map();
    const configurationText = (file) => {
        if (!configurations.has(file))
            configurations.set(file, files.read(file));
        return configurations.get(file);
    };
    const sources = new Map();
    const sourcesAt = (dir) => {
        let found = sources.get(dir);
        if (found !== undefined)
            return found;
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
    const loadPathsByFolder = new Map();
    const loadPathsFor = (fromFile) => {
        const folder = path.posix.dirname(fromFile);
        let lists = loadPathsByFolder.get(folder);
        if (lists !== undefined)
            return lists;
        for (let dir = folder;; dir = path.posix.dirname(dir)) {
            if (dir === '.')
                dir = '';
            const { vite, angular, rails } = sourcesAt(dir);
            lists = [...vite, ...angularLists(angular, fromFile), ...(rails === undefined ? [] : [[rails]])];
            if (lists.length > 0 || dir === '')
                break;
        }
        loadPathsByFolder.set(folder, lists);
        return lists;
    };
    const toolsFor = nearest((dir) => {
        const lists = new Map();
        let movesRoot = false;
        for (const [name, kind] of TOOL_FILES) {
            const file = joinRel(dir, name);
            if (!files.isFile(file))
                continue;
            const tool = kind;
            const own = lists.get(tool) ?? [];
            lists.set(tool, own);
            const text = configurationText(file);
            const read = text === undefined ? 'unknown' : readBundlerAliases(text, kind, dir);
            if (read === 'unknown')
                own.push('unknown');
            else
                own.push(...read);
            if (kind === 'vite')
                movesRoot ||= text === undefined || viteMovesRoot(text);
        }
        if (lists.size === 0)
            return undefined;
        const byTool = new Map([...lists].map(([tool, own]) => [tool, makeAliasTable(own)]));
        const table = byTool.size === 1 ? [...byTool.values()][0] : makeAliasTable([...lists.values()].flat());
        return { bundler: { dir, tools: [...lists.keys()], movesRoot }, table, byTool };
    });
    /** The tools of the nearest folder that configures any. */
    const sheetToolsFor = nearest((dir) => {
        const found = SHEET_TOOL_FILES.flatMap(([name, toolOf]) => {
            const file = joinRel(dir, name);
            return files.isFile(file) ? [toolOf(configurationText(file) ?? '')] : [];
        });
        return found.length === 0 ? undefined : found;
    });
    const ownFolder = (fromFile, callForm) => {
        const tools = sheetToolsFor(fromFile);
        // Sass maps a value that is an argument, a variable or a result of a function to another file even where the sheet is compiled by itself.
        if (!PARTIAL.test(fromFile))
            return !callForm.startsWith('url-value') || tools?.some((tool) => tool.endsWith('-mapped')) !== true;
        const movers = MOVED[callForm];
        return movers !== undefined && tools?.every((tool) => movers.includes(tool)) === true && !onViteLoadPath(fromFile);
    };
    const postcssFor = nearest((dir) => {
        const texts = [];
        for (const name of POSTCSS_FILES) {
            const file = joinRel(dir, name);
            if (files.isFile(file))
                texts.push(files.read(file) ?? '');
        }
        const manifest = packages.packageAt?.(dir)?.manifest;
        if (manifest?.postcss !== undefined)
            texts.push(JSON.stringify(manifest.postcss));
        return texts.length === 0 ? undefined : texts.some((text) => /postcss-?import/i.test(text) && GIVES_PATH.test(text));
    });
    /** The `paths` of the tsconfig of a file, as an alias: the first substitution that is there. */
    const tsPaths = (specifier, fromFile) => {
        const config = packages.tsconfigFor(fromFile);
        if (config === 'unknown')
            return { kind: 'unknown' };
        if (config?.paths === undefined)
            return undefined;
        const { base, map } = config.paths;
        const targets = (matchPattern(map, specifier) ?? []).flatMap((sub) => {
            const joined = sub.startsWith('/') ? joinUnder('', sub.slice(1)) : joinUnder(base, sub);
            return joined === undefined ? [] : [joined];
        });
        // The first that is there, as TypeScript, esbuild and webpack take it.
        const there = targets.find((target) => files.exists(target) || files.isFile(`${target}.css`));
        if (there !== undefined)
            return { kind: 'path', path: there };
        // A catch-all `*` hands what it does not find to the packages.
        const own = Object.keys(map).some((key) => key !== '*' && matchPattern({ [key]: [] }, specifier) !== undefined);
        return own && targets.length > 0 ? { kind: 'path', path: targets[0] } : undefined;
    };
    /** Vite moves back the addresses of the files its own importer resolves, and Sass alone reads a load path: a partial there may be read from the starting sheet. */
    const viteLoadPathsFor = nearest((dir) => {
        const { vite } = sourcesAt(dir);
        return vite.length > 0 ? vite : undefined;
    });
    const onViteLoadPath = (fromFile) => (viteLoadPathsFor(fromFile) ?? []).some((list) => list === 'unknown' || list.some((folder) => folder === '' || fromFile.startsWith(`${folder}/`)));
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
