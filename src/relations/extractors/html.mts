import type { DependencyExtractor } from './types.mjs';
import { templateTagUses } from './html-templates.mjs';

export const htmlExtractor: DependencyExtractor = {
  languages: new Set(['html']),
  rev: 1,
  declarations: () => [],
  uses: (file) => templateTagUses(file),
};
