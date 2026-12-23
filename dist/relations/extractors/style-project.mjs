import path from 'node:path';
import { joinRel } from '../file-view.mjs';
import { BUNDLER_CONFIG_FILES, makeAliasTable, readBundlerAliases, viteMovesRoot } from './bundler-alias.mjs';
import { joinUnder, matchPattern } from './typescript-resolve.mjs';
const PARTIAL = /(?:^|\/)_[^/]*\.scss$/;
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
export function makeStyleProject(files, packages, _report) {
    const toolsFor = nearest((dir) => {
        const lists = [];
        const tools = new Set();
        let movesRoot = false;
        for (const [name, kind] of TOOL_FILES) {
            const file = joinRel(dir, name);
            if (!files.isFile(file))
                continue;
            tools.add(kind);
            const text = files.read(file);
            const read = text === undefined ? 'unknown' : readBundlerAliases(text, kind, dir);
            if (read === 'unknown')
                lists.push('unknown');
            else
                lists.push(...read);
            if (kind === 'vite')
                movesRoot ||= text === undefined || viteMovesRoot(text);
        }
        return tools.size === 0 ? undefined : { bundler: { dir, tools: [...tools], movesRoot }, table: makeAliasTable(lists) };
    });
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
    return {
        settingsFor: (fromFile) => {
            const tools = toolsFor(fromFile);
            return {
                bundler: tools?.bundler,
                alias: (specifier) => (tools === undefined ? tsPaths(specifier, fromFile) : tools.table.lookup(specifier)),
                loadPaths: [],
                postcssPaths: postcssFor(fromFile) === true,
            };
        },
        readFromOwnFolder: ({ fromFile, language }) => language !== 'scss' || !PARTIAL.test(fromFile),
    };
}
