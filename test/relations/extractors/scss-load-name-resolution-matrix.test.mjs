// What Sass loads: one runCase-backed test per case of reference/relations/scss/ that `@use`, `@forward`, Sass's `@import`, `meta.load-css()` and `meta.load()` settle beside the file.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('SCSS: what Sass loads', () => {
  it('scss-use-relative-edge', async () => {
    await runCase('scss-use-relative-edge');
  });
  it('scss-use-partial-edge', async () => {
    await runCase('scss-use-partial-edge');
  });
  it('scss-use-explicit-extension-partial-edge', async () => {
    await runCase('scss-use-explicit-extension-partial-edge');
  });
  it('scss-use-index-edge', async () => {
    await runCase('scss-use-index-edge');
  });
  it('scss-use-file-beats-index-edge', async () => {
    await runCase('scss-use-file-beats-index-edge');
  });
  it('scss-use-scss-beats-css-edge', async () => {
    await runCase('scss-use-scss-beats-css-edge');
  });
  it('scss-use-loads-css-edge', async () => {
    await runCase('scss-use-loads-css-edge');
  });
  it('scss-use-explicit-css-edge', async () => {
    await runCase('scss-use-explicit-css-edge');
  });
  it('scss-use-loads-sass-edge', async () => {
    await runCase('scss-use-loads-sass-edge');
  });
  it('scss-use-partial-and-plain-ambiguous-silence', async () => {
    await runCase('scss-use-partial-and-plain-ambiguous-silence');
  });
  it('scss-use-scss-and-sass-ambiguous-silence', async () => {
    await runCase('scss-use-scss-and-sass-ambiguous-silence');
  });
  it('scss-use-underscore-written-no-fallback-silence', async () => {
    await runCase('scss-use-underscore-written-no-fallback-silence');
  });
  it('scss-use-underscore-directory-silence', async () => {
    await runCase('scss-use-underscore-directory-silence');
  });
  it('scss-use-dotted-name-edge', async () => {
    await runCase('scss-use-dotted-name-edge');
  });
  it('scss-use-case-mismatch-silence', async () => {
    await runCase('scss-use-case-mismatch-silence');
  });
  it('scss-use-relative-to-loading-file-edge', async () => {
    await runCase('scss-use-relative-to-loading-file-edge');
  });
  it('scss-use-entry-directory-not-searched-silence', async () => {
    await runCase('scss-use-entry-directory-not-searched-silence');
  });
  it('scss-use-query-and-fragment-edge', async () => {
    await runCase('scss-use-query-and-fragment-edge');
  });
  it('scss-use-percent-encoded-edge', async () => {
    await runCase('scss-use-percent-encoded-edge');
  });
  it('scss-use-as-with-edge', async () => {
    await runCase('scss-use-as-with-edge');
  });
  it('scss-use-comment-between-edge', async () => {
    await runCase('scss-use-comment-between-edge');
  });
  it('scss-use-builtin-silence', async () => {
    await runCase('scss-use-builtin-silence');
  });
  it('scss-use-file-named-like-builtin-edge', async () => {
    await runCase('scss-use-file-named-like-builtin-edge');
  });
  it('scss-use-in-comment-silence', async () => {
    await runCase('scss-use-in-comment-silence');
  });
  it('scss-use-in-string-silence', async () => {
    await runCase('scss-use-in-string-silence');
  });
  it('scss-use-uppercase-keyword-silence', async () => {
    await runCase('scss-use-uppercase-keyword-silence');
  });
  it('scss-use-missing-relative-silence', async () => {
    await runCase('scss-use-missing-relative-silence');
  });
  it('scss-use-escapes-repository-silence', async () => {
    await runCase('scss-use-escapes-repository-silence');
  });
  it('scss-forward-edge', async () => {
    await runCase('scss-forward-edge');
  });
  it('scss-forward-as-show-edge', async () => {
    await runCase('scss-forward-as-show-edge');
  });
  it('scss-forward-chain-member-edge', async () => {
    await runCase('scss-forward-chain-member-edge');
  });
  it('scss-import-list-edge', async () => {
    await runCase('scss-import-list-edge');
  });
  it('scss-import-nested-edge', async () => {
    await runCase('scss-import-nested-edge');
  });
  it('scss-import-only-file-edge', async () => {
    await runCase('scss-import-only-file-edge');
  });
  it('scss-use-ignores-import-only-edge', async () => {
    await runCase('scss-use-ignores-import-only-edge');
  });
  it('scss-import-only-forwards-main-edge', async () => {
    await runCase('scss-import-only-forwards-main-edge');
  });
  it('scss-import-mixed-list-edge', async () => {
    await runCase('scss-import-mixed-list-edge');
  });
  it('scss-import-css-with-query-edge', async () => {
    await runCase('scss-import-css-with-query-edge');
  });
  it('scss-import-interpolated-string-silence', async () => {
    await runCase('scss-import-interpolated-string-silence');
  });
  it('scss-import-interpolated-string-cut-at-hash-silence', async () => {
    await runCase('scss-import-interpolated-string-cut-at-hash-silence');
  });
  it('scss-import-in-comment-inside-list-edge', async () => {
    await runCase('scss-import-in-comment-inside-list-edge');
  });
  it('scss-import-glob-silence', async () => {
    await runCase('scss-import-glob-silence');
  });
  it('scss-load-css-literal-edge', async () => {
    await runCase('scss-load-css-literal-edge');
  });
  it('scss-load-css-named-argument-edge', async () => {
    await runCase('scss-load-css-named-argument-edge');
  });
  it('scss-load-css-aliased-meta-edge', async () => {
    await runCase('scss-load-css-aliased-meta-edge');
  });
  it('scss-load-css-star-meta-edge', async () => {
    await runCase('scss-load-css-star-meta-edge');
  });
  it('scss-load-css-variable-silence', async () => {
    await runCase('scss-load-css-variable-silence');
  });
  it('scss-load-css-interpolated-silence', async () => {
    await runCase('scss-load-css-interpolated-silence');
  });
  it('scss-load-css-own-mixin-silence', async () => {
    await runCase('scss-load-css-own-mixin-silence');
  });
  it('scss-load-css-other-module-silence', async () => {
    await runCase('scss-load-css-other-module-silence');
  });
  it('scss-meta-load-literal-edge', async () => {
    await runCase('scss-meta-load-literal-edge');
  });
  it('scss-unknown-function-is-css-silence', async () => {
    await runCase('scss-unknown-function-is-css-silence');
  });
  it('scss-extend-class-silence', async () => {
    await runCase('scss-extend-class-silence');
  });
  it('scss-use-escape-in-path-edge', async () => {
    await runCase('scss-use-escape-in-path-edge');
  });
  it('scss-use-parent-directory-index-edge', async () => {
    await runCase('scss-use-parent-directory-index-edge');
  });
  it('scss-forward-builtin-silence', async () => {
    await runCase('scss-forward-builtin-silence');
  });
  it('scss-import-interpolated-media-silence', async () => {
    await runCase('scss-import-interpolated-media-silence');
  });
  it('scss-import-uppercase-css-extension-silence', async () => {
    await runCase('scss-import-uppercase-css-extension-silence');
  });
  it('scss-import-inside-css-file-silence', async () => {
    await runCase('scss-import-inside-css-file-silence');
  });
  it('scss-load-css-relative-to-its-file-edge', async () => {
    await runCase('scss-load-css-relative-to-its-file-edge');
  });
  it('scss-load-css-import-only-ignored-edge', async () => {
    await runCase('scss-load-css-import-only-ignored-edge');
  });
  it('scss-meta-load-variable-silence', async () => {
    await runCase('scss-meta-load-variable-silence');
  });
  it('scss-use-below-unclosed-rule-edge', async () => {
    await runCase('scss-use-below-unclosed-rule-edge');
  });
  it('scss-use-css-scss-file-not-found-silence', async () => {
    await runCase('scss-use-css-scss-file-not-found-silence');
  });
});
