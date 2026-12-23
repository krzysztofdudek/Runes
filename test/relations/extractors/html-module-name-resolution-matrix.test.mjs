// An `import` inside a page: the catalogue cases (reference/relations/html/) of the import map, the browser's rules and Vite's. What Chromium and Vite 8 do with them was asked of both.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('HTML: modules and import maps', () => {
  it('html-classic-require-name-silence', () => runCase('html-classic-require-name-silence'));
  it('html-importmap-after-module-silence', () => runCase('html-importmap-after-module-silence'));
  it('html-importmap-cdn-value-silence', () => runCase('html-importmap-cdn-value-silence'));
  it('html-importmap-exact-key-edge', () => runCase('html-importmap-exact-key-edge'));
  it('html-importmap-invalid-value-silence', () => runCase('html-importmap-invalid-value-silence'));
  it('html-importmap-prefix-longest-edge', () => runCase('html-importmap-prefix-longest-edge'));
  it('html-importmap-remaps-relative-specifier-edge', () => runCase('html-importmap-remaps-relative-specifier-edge'));
  it('html-importmap-scopes-silence', () => runCase('html-importmap-scopes-silence'));
  it('html-importmap-second-map-keeps-first-edge', () => runCase('html-importmap-second-map-keeps-first-edge'));
  it('html-inline-classic-dynamic-import-edge', () => runCase('html-inline-classic-dynamic-import-edge'));
  it('html-inline-module-bare-import-silence', () => runCase('html-inline-module-bare-import-silence'));
  it('html-inline-module-no-extension-silence', () => runCase('html-inline-module-no-extension-silence'));
  it('html-inline-module-relative-import-edge', () => runCase('html-inline-module-relative-import-edge'));
  it('html-inline-module-under-base-silence', () => runCase('html-inline-module-under-base-silence'));
  it('html-inline-script-is-not-typescript-silence', () => runCase('html-inline-script-is-not-typescript-silence'));
  it('html-modulepreload-past-importmap-edge', () => runCase('html-modulepreload-past-importmap-edge'));
  it('html-speculation-rules-silence', () => runCase('html-speculation-rules-silence'));
  it('html-vite-importmap-silence', () => runCase('html-vite-importmap-silence'));
  it('html-vite-inline-module-js-beside-ts-edge', () => runCase('html-vite-inline-module-js-beside-ts-edge'));
  it('html-vite-inline-module-package-types-edge', () => runCase('html-vite-inline-module-package-types-edge'));
  it('html-vite-inline-module-public-code-silence', () => runCase('html-vite-inline-module-public-code-silence'));
  it('html-vite-inline-module-without-extension-edge', () => runCase('html-vite-inline-module-without-extension-edge'));
  it('html-vite-inline-module-workspace-package-edge', () => runCase('html-vite-inline-module-workspace-package-edge'));
});
