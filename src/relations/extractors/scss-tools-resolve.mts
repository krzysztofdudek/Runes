import path from 'node:path';
import { joinRel } from '../file-view.mjs';
import { joinUnder, matchSubpathKey, normalizeExports } from './typescript-resolve.mjs';
import { pickStyleTarget } from './style-package.mjs';
import type { StyleResolveDeps } from './css-resolve.mjs';

/** The file a build tool takes. undefined: it finds none. null: it may take one that Runes cannot name. */
export type Taken = string | null | undefined;

/** A name that is nothing but `.css` has no ending. */
export const ENDING = /(?<=[^/])\.(?:scss|sass|css)$/;
const SCRIPT = /\.(?:[cm]?[jt]sx?|json)$/;
const VITE_ENDINGS = ['.scss', '.sass', '.css'];
const WEBPACK_ENDINGS = ['.sass', '.scss', '.css'];

/** A path or an address with a `_` before its last name. */
export function partial(place: string): string {
  const slash = place.lastIndexOf('/') + 1;
  return `${place.slice(0, slash)}_${place.slice(slash)}`;
}

const manifestAt = (deps: StyleResolveDeps, place: string): Record<string, unknown> | undefined => deps.packages.packageAt?.(place)?.manifest as Record<string, unknown> | undefined;

/** The sheet the first of `fields` names. A sheet that is not there is null: the tools pass it over only until a build has written it. */
function named(deps: StyleResolveDeps, place: string, fields: readonly string[]): Taken {
  const { files } = deps;
  const manifest = manifestAt(deps, place);
  for (const field of fields) {
    const value = manifest?.[field];
    if (typeof value !== 'string' || value === '' || SCRIPT.test(value)) continue;
    const at = joinUnder(place, value);
    if (ENDING.test(value)) return at !== undefined && files.isFile(at) ? at : null;
    // `main` without an ending most often names a script.
    if (field !== 'main' || (at !== undefined && ['', '/_index', '/index'].some((name) => WEBPACK_ENDINGS.some((ending) => files.isFile(`${at}${name}${ending}`))))) return null;
  }
  return undefined;
}

/** What Vite takes at a place: the name with each ending, then the folder (the sheet its `package.json` names, `index`, `_index`), and only then the partial. `.import` files mean nothing to it. */
export function viteTakes(deps: StyleResolveDeps, place: string, folderOnly: boolean): Taken {
  const there = (candidates: string[]): string | undefined => candidates.find((file) => deps.files.isFile(file));
  if (ENDING.test(place)) return there([place, partial(place)]);
  const own = folderOnly || place === '' ? [] : VITE_ENDINGS.map((ending) => `${place}${ending}`);
  const beside = there(own);
  if (beside !== undefined) return beside;
  const sheet = named(deps, place, ['sass', 'style']);
  if (sheet !== undefined) return sheet;
  const exports = manifestAt(deps, place)?.exports;
  if (exports === undefined || exports === null) {
    const index = there(['index', '_index'].flatMap((name) => VITE_ENDINGS.map((ending) => joinRel(place, `${name}${ending}`))));
    if (index !== undefined) return index;
  } else {
    const root = matchSubpathKey(normalizeExports(exports), '.');
    if (root !== undefined) {
      const [file, other] = ['production', 'development'].map((mode) => pickStyleTarget(root.value, ['sass', 'style', 'default', 'import', mode]));
      const at = file === undefined || file !== other || !ENDING.test(file) ? undefined : joinUnder(place, file);
      return at !== undefined && deps.files.isFile(at) ? at : null;
    }
  }
  return there(own.map(partial));
}

/** What webpack takes in a folder: the sheet its `package.json` names in `sass`, `style` or `main`, then `_index` and `index`. */
export function webpackTakesInFolder(deps: StyleResolveDeps, folder: string, importOnly: boolean): Taken {
  const sheet = named(deps, folder, ['sass', 'style', 'main']);
  if (sheet !== undefined) return sheet;
  const names = importOnly ? ['_index.import', '_index', 'index.import', 'index'] : ['_index', 'index'];
  return names.flatMap((name) => WEBPACK_ENDINGS.map((ending) => joinRel(folder, `${name}${ending}`))).find((file) => deps.files.isFile(file));
}

/** What webpack takes for the spellings of one address, the one with `_` first: each as a file, with each ending, and as a folder, before the next is tried. So `_a.css` goes before `a.scss`, where Sass does the opposite. */
export function webpackTakes(deps: StyleResolveDeps, places: readonly string[], importOnly: boolean): Taken {
  const marked = importOnly ? places.map((place) => (ENDING.test(place) ? place.replace(ENDING, '.import$&') : `${place}.import`)) : [];
  for (const place of [...marked, ...places]) {
    const file = [...(ENDING.test(place) ? [place] : []), ...WEBPACK_ENDINGS.map((ending) => `${place}${ending}`)].find((candidate) => deps.files.isFile(candidate));
    if (file !== undefined) return file;
    const inFolder = deps.files.isDirectory(place) ? webpackTakesInFolder(deps, place, importOnly) : undefined;
    if (inFolder !== undefined) return inFolder;
  }
  return undefined;
}
