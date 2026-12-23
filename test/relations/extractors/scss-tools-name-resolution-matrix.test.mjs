// What the build tools add to Sass's search: one runCase-backed test per case of reference/relations/scss/ about a package, an alias, a load path, an address from the root, or Vite's own order.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('SCSS: packages, load paths and build tools', () => {
  it('scss-alias-of-one-tool-beside-package-silence', async () => {
    await runCase('scss-alias-of-one-tool-beside-package-silence');
  });
  it('scss-vite-package-exports-folder-two-indexes-edge', async () => {
    await runCase('scss-vite-package-exports-folder-two-indexes-edge');
  });
  it('scss-package-exports-folder-two-indexes-silence', async () => {
    await runCase('scss-package-exports-folder-two-indexes-silence');
  });
  it('scss-package-exports-folder-plain-index-edge', async () => {
    await runCase('scss-package-exports-folder-plain-index-edge');
  });
  it('scss-package-exports-folder-manifest-main-silence', async () => {
    await runCase('scss-package-exports-folder-manifest-main-silence');
  });
  it('scss-package-exports-folder-manifest-edge', async () => {
    await runCase('scss-package-exports-folder-manifest-edge');
  });
  it('scss-package-exports-folder-edge', async () => {
    await runCase('scss-package-exports-folder-edge');
  });
  it('scss-package-exports-folder-by-mode-silence', async () => {
    await runCase('scss-package-exports-folder-by-mode-silence');
  });
  it('scss-workspace-package-subpath-edge', async () => {
    await runCase('scss-workspace-package-subpath-edge');
  });
  it('scss-dependency-bare-path-edge', async () => {
    await runCase('scss-dependency-bare-path-edge');
  });
  it('scss-dependency-link-trailing-slash-edge', async () => {
    await runCase('scss-dependency-link-trailing-slash-edge');
  });
  it('scss-workspace-package-sass-field-edge', async () => {
    await runCase('scss-workspace-package-sass-field-edge');
  });
  it('scss-workspace-package-exports-hide-subpath-silence', async () => {
    await runCase('scss-workspace-package-exports-hide-subpath-silence');
  });
  it('scss-pkg-url-workspace-edge', async () => {
    await runCase('scss-pkg-url-workspace-edge');
  });
  it('scss-external-package-silence', async () => {
    await runCase('scss-external-package-silence');
  });
  it('scss-tilde-package-silence', async () => {
    await runCase('scss-tilde-package-silence');
  });
  it('scss-undeclared-bare-name-silence', async () => {
    await runCase('scss-undeclared-bare-name-silence');
  });
  it('scss-angular-include-path-edge', async () => {
    await runCase('scss-angular-include-path-edge');
  });
  it('scss-load-path-after-relative-edge', async () => {
    await runCase('scss-load-path-after-relative-edge');
  });
  it('scss-vite-alias-edge', async () => {
    await runCase('scss-vite-alias-edge');
  });
  it('scss-config-in-javascript-silence', async () => {
    await runCase('scss-config-in-javascript-silence');
  });
  it('scss-external-pkg-url-silence', async () => {
    await runCase('scss-external-pkg-url-silence');
  });
  it('scss-tilde-slash-alias-silence', async () => {
    await runCase('scss-tilde-slash-alias-silence');
  });
  it('scss-vite-load-path-edge', async () => {
    await runCase('scss-vite-load-path-edge');
  });
  it('scss-rails-load-path-edge', async () => {
    await runCase('scss-rails-load-path-edge');
  });
  it('scss-package-before-load-path-edge', async () => {
    await runCase('scss-package-before-load-path-edge');
  });
  it('scss-dot-path-on-load-path-edge', async () => {
    await runCase('scss-dot-path-on-load-path-edge');
  });
  it('scss-tilde-workspace-package-edge', async () => {
    await runCase('scss-tilde-workspace-package-edge');
  });
  it('scss-root-absolute-under-vite-edge', async () => {
    await runCase('scss-root-absolute-under-vite-edge');
  });
  it('scss-root-absolute-outside-silence', async () => {
    await runCase('scss-root-absolute-outside-silence');
  });
  it('scss-vite-css-beside-partial-silence', async () => {
    await runCase('scss-vite-css-beside-partial-silence');
  });
  it('scss-vite-import-only-silence', async () => {
    await runCase('scss-vite-import-only-silence');
  });
  it('scss-vite-folder-beside-partial-silence', async () => {
    await runCase('scss-vite-folder-beside-partial-silence');
  });
  it('scss-compiler-dependency-load-path-silence', async () => {
    await runCase('scss-compiler-dependency-load-path-silence');
  });
  it('scss-dependency-and-load-path-silence', async () => {
    await runCase('scss-dependency-and-load-path-silence');
  });
  it('scss-exports-hide-subpath-load-path-silence', async () => {
    await runCase('scss-exports-hide-subpath-load-path-silence');
  });
  it('scss-folder-manifest-edge', async () => {
    await runCase('scss-folder-manifest-edge');
  });
  it('scss-folder-manifest-no-tool-silence', async () => {
    await runCase('scss-folder-manifest-no-tool-silence');
  });
  it('scss-load-path-beside-importer-silence', async () => {
    await runCase('scss-load-path-beside-importer-silence');
  });
  it('scss-load-path-css-beside-partial-edge', async () => {
    await runCase('scss-load-path-css-beside-partial-edge');
  });
  it('scss-load-path-import-only-edge', async () => {
    await runCase('scss-load-path-import-only-edge');
  });
  it('scss-package-pattern-partial-edge', async () => {
    await runCase('scss-package-pattern-partial-edge');
  });
  it('scss-package-without-sheet-load-path-edge', async () => {
    await runCase('scss-package-without-sheet-load-path-edge');
  });
  it('scss-vite-package-main-beside-index-silence', async () => {
    await runCase('scss-vite-package-main-beside-index-silence');
  });
  it('scss-webpack-alias-css-partial-silence', async () => {
    await runCase('scss-webpack-alias-css-partial-silence');
  });
  it('scss-webpack-folder-manifest-edge', async () => {
    await runCase('scss-webpack-folder-manifest-edge');
  });
  it('scss-webpack-tilde-slash-root-edge', async () => {
    await runCase('scss-webpack-tilde-slash-root-edge');
  });
});
