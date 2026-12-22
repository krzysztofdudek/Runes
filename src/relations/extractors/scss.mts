import type { DependencyExtractor } from './types.mjs';
import { cssImportUses } from './css-imports.mjs';
import { cssUrlUses } from './css-urls.mjs';
import { cssFromUses } from './css-from.mjs';
import { scssLoadUses } from './scss-loads.mjs';

export const scssExtractor: DependencyExtractor = {
  languages: new Set(['scss']),
  rev: 1,
  declarations: () => [],
  uses: (file) => [...cssImportUses(file), ...cssUrlUses(file), ...cssFromUses(file), ...scssLoadUses(file)],
};
