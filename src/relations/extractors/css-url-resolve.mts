import type { StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** The file an asset address names (`url`, `url-string`). */
export function resolveCssUrl(_use: StyleUse, _deps: StyleResolveDeps): StyleAnswer {
  return undefined;
}
