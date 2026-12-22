import type { DependencyExtractor } from './types.mjs';
import { cssImportUses } from './css-imports.mjs';
import { cssUrlUses } from './css-urls.mjs';
import { cssFromUses } from './css-from.mjs';

export const cssExtractor: DependencyExtractor = {
  languages: new Set(['css']),
  rev: 1,
  declarations: () => [],
  uses: (file) => [...cssImportUses(file), ...cssUrlUses(file), ...cssFromUses(file)],
};
