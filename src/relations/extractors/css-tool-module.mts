import type { StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** The script `@config` and `@plugin` name (`style-tool`). */
export function resolveCssToolModule(_use: StyleUse, _deps: StyleResolveDeps): StyleAnswer {
  return undefined;
}
