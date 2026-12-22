import type { FileSource } from '../file-view.mjs';
import type { DiagnosticSink } from '../diagnostics.mjs';
import type { AliasEntry } from './bundler-alias.mjs';

/** The settings that govern one stylesheet. */
export interface StyleSettings {
  tool?: 'vite' | 'webpack' | 'next' | 'angular';
  aliases: readonly AliasEntry[];
  loadPaths: readonly string[];
  publicDir?: string;
}

export interface StyleProject {
  settingsFor(fromFile: string): StyleSettings;
}

export function makeStyleProject(_files: FileSource, _isExcluded?: (repoRelPosix: string) => boolean, _report?: DiagnosticSink): StyleProject {
  return { settingsFor: () => ({ aliases: [], loadPaths: [] }) };
}
