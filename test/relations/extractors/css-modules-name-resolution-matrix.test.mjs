import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

// The cases under reference/relations/css/ of CSS Modules and Tailwind.
describe('CSS name resolution: CSS Modules and Tailwind', () => {
  it('css-composes-alias-beside-folder-edge', () => runCase('css-composes-alias-beside-folder-edge'));
  it('css-composes-bare-file-edge', () => runCase('css-composes-bare-file-edge'));
  it('css-composes-from-file-edge', () => runCase('css-composes-from-file-edge'));
  it('css-composes-global-silence', () => runCase('css-composes-global-silence'));
  it('css-composes-local-silence', () => runCase('css-composes-local-silence'));
  it('css-composes-relative-alias-edge', () => runCase('css-composes-relative-alias-edge'));
  it('css-composes-two-sources-edge', () => runCase('css-composes-two-sources-edge'));
  it('css-composes-value-name-last-edge', () => runCase('css-composes-value-name-last-edge'));
  it('css-icss-import-edge', () => runCase('css-icss-import-edge'));
  it('css-tailwind-apply-silence', () => runCase('css-tailwind-apply-silence'));
  it('css-tailwind-config-edge', () => runCase('css-tailwind-config-edge'));
  it('css-tailwind-plugin-file-edge', () => runCase('css-tailwind-plugin-file-edge'));
  it('css-tailwind-plugin-folder-edge', () => runCase('css-tailwind-plugin-folder-edge'));
  it('css-tailwind-plugin-package-outside-silence', () => runCase('css-tailwind-plugin-package-outside-silence'));
  it('css-tailwind-reference-edge', () => runCase('css-tailwind-reference-edge'));
  it('css-tailwind-script-two-tools-silence', () => runCase('css-tailwind-script-two-tools-silence'));
  it('css-tailwind-source-glob-silence', () => runCase('css-tailwind-source-glob-silence'));
  it('css-tailwind-source-option-silence', () => runCase('css-tailwind-source-option-silence'));
  it('css-value-definition-path-silence', () => runCase('css-value-definition-path-silence'));
  it('css-value-import-edge', () => runCase('css-value-import-edge'));
  it('css-value-import-through-name-edge', () => runCase('css-value-import-through-name-edge'));
  it('css-value-name-of-name-edge', () => runCase('css-value-name-of-name-edge'));
  it('css-var-from-file-edge', () => runCase('css-var-from-file-edge'));
  it('css-var-from-global-silence', () => runCase('css-var-from-global-silence'));
});
