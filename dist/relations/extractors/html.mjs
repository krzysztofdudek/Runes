import { templateTagUses } from './html-templates.mjs';
export const htmlExtractor = {
    languages: new Set(['html']),
    rev: 1,
    declarations: () => [],
    uses: (file) => templateTagUses(file),
};
