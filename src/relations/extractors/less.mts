import type { DependencyExtractor } from './types.mjs';
import { lessLoadUses } from './less-loads.mjs';
import { lessUrlUses } from './less-urls.mjs';
import { lessFromUses } from './less-from.mjs';

export const lessExtractor: DependencyExtractor = {
  languages: new Set(['less']),
  rev: 1,
  declarations: () => [],
  uses: (file) => [...lessLoadUses(file), ...lessUrlUses(file), ...lessFromUses(file)],
};
