import path from 'node:path';
import type { StyleResolveDeps } from './css-resolve.mjs';
import { resolveTsPath, splitPackageSpecifier } from './typescript-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** What is tried after the name of a script by Tailwind's command and its PostCSS plugin, and by its Vite plugin, which asks Vite first. */
const ENDINGS = ['.js', '.json', '.node', '.ts'];
const VITE_ENDINGS = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'];

/** The script `@config` and `@plugin` name (`style-tool`). */
export function resolveCssToolModule(use: StyleUse, deps: StyleResolveDeps): StyleAnswer {
  const name = use.specifier;
  if (/^\.\.?(?:\/|$)/.test(name)) {
    if (!deps.project.readFromOwnFolder(use)) return { miss: 'unfollowed' };
    const joined = path.posix.join(path.posix.dirname(use.fromFile), name);
    if (joined === '..' || joined.startsWith('../')) return { miss: 'outside' };
    const isFile = (file: string): boolean => deps.files.isFile(file);
    // A name that ends as a folder names no file beside the sheet.
    const folder = /(?:^|\/)\.{0,2}$/.test(name);
    if (!folder && isFile(joined)) return { file: joined };
    const index = path.posix.join(joined, 'index');
    // The `package.json` of a folder may name another script than its index.
    const bases = [...(folder ? [] : [joined]), ...(isFile(path.posix.join(joined, 'package.json')) ? [] : [index])];
    const first = (endings: readonly string[]): string | undefined => bases.flatMap((base) => endings.map((ending) => base + ending)).find(isFile);
    const file = first(ENDINGS);
    if (file === undefined) return { miss: 'unfollowed' };
    const vite = first(VITE_ENDINGS);
    return vite === undefined || vite === file ? { file } : { miss: { split: [file, vite].sort() } };
  }
  // A package of the repository, or a `#` import of the nearest one, is bound as TypeScript binds it.
  const split = splitPackageSpecifier(name);
  if (!name.startsWith('#') && (split === undefined || deps.packages.packageNamed(split[0], use.fromFile) === undefined)) return { miss: 'outside' };
  const file = resolveTsPath(name, use.fromFile, (candidate) => deps.files.isFile(candidate), deps.packages);
  return file === undefined ? { miss: 'unfollowed' } : { file };
}
