import { type StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';
/** The file an asset address names (`url`, `url-string`): read once for each tool and each mode of a build, and an edge needs one file from them all. */
export declare function resolveCssUrl(use: StyleUse, deps: StyleResolveDeps): StyleAnswer;
