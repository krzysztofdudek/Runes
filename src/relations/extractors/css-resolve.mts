import type { FileSource } from '../file-view.mjs';
import type { TsResolveDeps } from './typescript-resolve.mjs';
import type { StyleProject } from './style-project.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** What every resolver of a stylesheet address is given. */
export interface StyleResolveDeps {
  /** The files an address may name, each under its exact case. A file the caller excludes is not among them, so nobody asks about it again. */
  files: FileSource;
  packages: TsResolveDeps;
  project: StyleProject;
}

/** The file a stylesheet address names (`style-import`, `style-from`). */
export function resolveCssPath(_use: StyleUse, _deps: StyleResolveDeps): StyleAnswer {
  return undefined;
}
