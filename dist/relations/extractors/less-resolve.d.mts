import { type FileSource } from '../file-view.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';
/** What the resolvers of Less are given. They reach nothing of TypeScript, CSS or a stylesheet's settings by themselves. */
export interface LessResolveDeps {
    /** The files an address may name, each under its exact case; a file the caller excludes is not among them. */
    files: FileSource;
    /** What the package of a bare address is, `a` of `a/b.less`: `repository`, a package of that name is in the repository; `outside`, a `package.json` above the file declares it and the repository holds none; undefined, neither, or the address is no bare name. */
    packageOf(specifier: string, fromFile: string): 'repository' | 'outside' | undefined;
}
/** The tools whose order of looking Runes knows. Without a configuration all three are asked. */
export type LessTool = 'less' | 'webpack' | 'vite';
/** The file a Less import names (`less-import`, `less-inline`), as each of `tools` finds it. */
export declare function lessImportOf(use: StyleUse, tools: readonly LessTool[], deps: LessResolveDeps): StyleAnswer;
/** The file a Less import names (`less-import`, `less-inline`). */
export declare function resolveLessImport(use: StyleUse, deps: LessResolveDeps): StyleAnswer;
