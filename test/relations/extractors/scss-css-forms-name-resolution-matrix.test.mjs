// What Sass leaves to CSS: one runCase-backed test per case of reference/relations/scss/ about url(), a plain @import and composes in a .scss file.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('SCSS: the addresses Sass leaves in its output', () => {
  it('scss-import-css-extension-silence', async () => {
    await runCase('scss-import-css-extension-silence');
  });
  it('scss-import-url-function-silence', async () => {
    await runCase('scss-import-url-function-silence');
  });
  it('scss-import-media-query-silence', async () => {
    await runCase('scss-import-media-query-silence');
  });
  it('scss-import-layer-silence', async () => {
    await runCase('scss-import-layer-silence');
  });
  it('scss-import-http-silence', async () => {
    await runCase('scss-import-http-silence');
  });
  it('scss-url-interpolated-silence', async () => {
    await runCase('scss-url-interpolated-silence');
  });
  it('scss-url-variable-silence', async () => {
    await runCase('scss-url-variable-silence');
  });
  it('scss-url-data-silence', async () => {
    await runCase('scss-url-data-silence');
  });
  it('scss-url-double-slash-not-comment-silence', async () => {
    await runCase('scss-url-double-slash-not-comment-silence');
  });
  it('scss-url-relative-in-partial-silence', async () => {
    await runCase('scss-url-relative-in-partial-silence');
  });
  it('scss-url-in-partial-under-vite-edge', async () => {
    await runCase('scss-url-in-partial-under-vite-edge');
  });
  it('scss-url-own-file-edge', async () => {
    await runCase('scss-url-own-file-edge');
  });
  it('scss-composes-from-edge', async () => {
    await runCase('scss-composes-from-edge');
  });
  it('scss-image-set-string-edge', async () => {
    await runCase('scss-image-set-string-edge');
  });
  it('scss-import-url-in-partial-under-vite-silence', async () => {
    await runCase('scss-import-url-in-partial-under-vite-silence');
  });
  it('scss-url-in-partial-beside-webpack-silence', async () => {
    await runCase('scss-url-in-partial-beside-webpack-silence');
  });
  it('scss-url-in-vue-style-edge', async () => {
    await runCase('scss-url-in-vue-style-edge');
  });
  it('scss-alias-finds-nothing-load-path-edge', async () => {
    await runCase('scss-alias-finds-nothing-load-path-edge');
  });
  it('scss-url-on-load-path-under-vite-silence', async () => {
    await runCase('scss-url-on-load-path-under-vite-silence');
  });
  it('scss-url-in-variable-under-vite-edge', async () => {
    await runCase('scss-url-in-variable-under-vite-edge');
  });
  it('scss-url-in-map-under-vite-edge', async () => {
    await runCase('scss-url-in-map-under-vite-edge');
  });
  it('scss-url-in-return-under-vite-edge', async () => {
    await runCase('scss-url-in-return-under-vite-edge');
  });
  it('scss-url-in-include-under-vite-edge', async () => {
    await runCase('scss-url-in-include-under-vite-edge');
  });
  it('scss-url-in-parameter-default-under-vite-edge', async () => {
    await runCase('scss-url-in-parameter-default-under-vite-edge');
  });
  it('scss-url-in-variable-own-file-edge', async () => {
    await runCase('scss-url-in-variable-own-file-edge');
  });
  it('scss-url-in-variable-under-next-silence', async () => {
    await runCase('scss-url-in-variable-under-next-silence');
  });
  it('scss-url-root-absolute-in-partial-edge', async () => {
    await runCase('scss-url-root-absolute-in-partial-edge');
  });
  it('scss-url-package-in-partial-edge', async () => {
    await runCase('scss-url-package-in-partial-edge');
  });
  it('scss-url-package-beside-folder-in-partial-silence', async () => {
    await runCase('scss-url-package-beside-folder-in-partial-silence');
  });
  it('scss-url-alias-in-partial-edge', async () => {
    await runCase('scss-url-alias-in-partial-edge');
  });
  it('scss-import-css-in-partial-under-vite-edge', async () => {
    await runCase('scss-import-css-in-partial-under-vite-edge');
  });
  it('scss-import-css-second-in-partial-under-vite-silence', async () => {
    await runCase('scss-import-css-second-in-partial-under-vite-silence');
  });
  it('scss-import-css-in-partial-beside-next-silence', async () => {
    await runCase('scss-import-css-in-partial-beside-next-silence');
  });
});
