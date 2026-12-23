import type { StyleResolveDeps } from './css-resolve.mjs';
/** The file a build tool takes. undefined: it finds none. null: it may take one that Runes cannot name. */
export type Taken = string | null | undefined;
/** A name that is nothing but `.css` has no ending. */
export declare const ENDING: RegExp;
/** A path or an address with a `_` before its last name. */
export declare function partial(place: string): string;
/** What Vite takes at a place: the name with each ending, then the folder (the sheet its `package.json` names, `index`, `_index`), and only then the partial. `.import` files mean nothing to it. */
export declare function viteTakes(deps: StyleResolveDeps, place: string, folderOnly: boolean): Taken;
/** What webpack takes in a folder: the sheet its `package.json` names in `sass`, `style` or `main`, then `_index` and `index`. */
export declare function webpackTakesInFolder(deps: StyleResolveDeps, folder: string, importOnly: boolean): Taken;
/** What webpack takes for the spellings of one address, the one with `_` first: each as a file, with each ending, and as a folder, before the next is tried. So `_a.css` goes before `a.scss`, where Sass does the opposite. */
export declare function webpackTakes(deps: StyleResolveDeps, places: readonly string[], importOnly: boolean): Taken;
