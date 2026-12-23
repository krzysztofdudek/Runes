import type { LessResolveDeps } from './less-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** The file `@plugin`, `data-uri()` and the image functions name (`less-plugin`, `less-data-uri`, `less-image`). */
export function resolveLessFile(_use: StyleUse, _deps: LessResolveDeps): StyleAnswer {
  return { miss: 'unfollowed' };
}
