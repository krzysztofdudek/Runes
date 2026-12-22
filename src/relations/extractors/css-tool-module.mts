import path from 'node:path';
import type { StyleResolveDeps } from './css-resolve.mjs';
import { resolveTsPath, splitPackageSpecifier } from './typescript-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** What Tailwind tries after the name of a script, the file as it is named first. */
const ENDINGS = ['', '.js', '.json', '.node', '.ts'];

/** The script `@config` and `@plugin` name (`style-tool`). */
export function resolveCssToolModule(use: StyleUse, deps: StyleResolveDeps): StyleAnswer {
  const name = use.specifier;
  if (/^\.\.?(?:\/|$)/.test(name)) {
    if (!deps.project.readFromOwnFolder(use)) return { miss: 'unfollowed' };
    const joined = path.posix.join(path.posix.dirname(use.fromFile), name);
    if (joined === '..' || joined.startsWith('../')) return { miss: 'outside' };
    // A name that ends as a folder names no file.
    if (!/(?:^|\/)\.{0,2}$/.test(name)) for (const ending of ENDINGS) if (deps.files.isFile(joined + ending)) return { file: joined + ending };
    return { miss: 'unfollowed' };
  }
  // A package of the repository, or a `#` import of the nearest one, is bound as TypeScript binds it.
  const split = splitPackageSpecifier(name);
  if (!name.startsWith('#') && (split === undefined || deps.packages.packageNamed(split[0], use.fromFile) === undefined)) return { miss: 'outside' };
  const file = resolveTsPath(name, use.fromFile, (candidate) => deps.files.isFile(candidate), deps.packages);
  return file === undefined ? { miss: 'unfollowed' } : { file };
}
