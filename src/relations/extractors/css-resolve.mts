import type { FileSource } from '../file-view.mjs';
import type { TsResolveDeps } from './typescript-resolve.mjs';
import type { StyleProject } from './style-project.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** What every resolver of a stylesheet address is given. A file is found in `files` only under its exact case, and one that `isExcluded` names does not exist. */
export interface StyleResolveDeps {
  files: FileSource;
  isExcluded?: (repoRelPosix: string) => boolean;
  packages: TsResolveDeps;
  project: StyleProject;
}

/** The file a stylesheet address names (`style-import`, `style-from`). */
export function resolveCssPath(_use: StyleUse, _deps: StyleResolveDeps): StyleAnswer {
  return undefined;
}
