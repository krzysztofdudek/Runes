import type { FileSource } from '../file-view.mjs';
import type { DiagnosticSink } from '../diagnostics.mjs';
import type { AliasAnswer } from './bundler-alias.mjs';
import type { TsResolveDeps } from './typescript-resolve.mjs';

/** The settings that govern one stylesheet. */
export interface StyleSettings {
  /** The nearest folder at or above the sheet that holds a Vite or webpack configuration, and whose they are. `/` and `~/` start there. undefined: there is none, and only then the `paths` of a tsconfig apply. */
  bundler?: {
    dir: string;
    tools: ReadonlyArray<'vite' | 'webpack'>;
    /** Whether a Vite configuration sets `root` or `publicDir`, so that `/` and `~/` start in a place Runes does not follow. */
    movesRoot: boolean;
  };
  /** What the aliases of that folder make of an address as it is written. undefined: none takes it. `unknown`: one that cannot be read may take it, or two disagree. */
  alias(specifier: string): AliasAnswer | undefined;
  /** The folders Sass searches, in order, one list for each configuration of the nearest folder that sets any; `'unknown'` for a list that cannot be read. */
  loadPaths: ReadonlyArray<readonly string[] | 'unknown'>;
  /** Whether a PostCSS configuration gives `postcss-import` a `path` or a `resolve`, so that a bare name may lead anywhere. */
  postcssPaths: boolean;
}

export interface StyleProject {
  settingsFor(fromFile: string): StyleSettings;
  /** Whether a relative address of this use is read from the folder of the file it stands in. false: a tool may read it from the sheet that loads this one, so the address is `unfollowed`. */
  readFromOwnFolder(use: { fromFile: string; language: string; callForm: string }): boolean;
}

const PARTIAL = /(?:^|\/)_[^/]*\.scss$/;

export function makeStyleProject(_files: FileSource, _packages: TsResolveDeps, _report?: DiagnosticSink): StyleProject {
  return {
    settingsFor: () => ({ alias: () => undefined, loadPaths: [], postcssPaths: false }),
    readFromOwnFolder: ({ fromFile, language }) => language !== 'scss' || !PARTIAL.test(fromFile),
  };
}
