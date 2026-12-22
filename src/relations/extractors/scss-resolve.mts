import type { StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** The file a Sass load names (`sass-use`, `sass-import`), by Sass's own order. */
export function resolveScssLoad(_use: StyleUse, _deps: StyleResolveDeps): StyleAnswer {
  return undefined;
}
