// What Less loads with `@import`: one runCase-backed test per case of reference/relations/less/ that the files beside settle.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('Less: what an @import loads', () => {
  it('less-import-extensionless-edge', async () => {
    await runCase('less-import-extensionless-edge');
  });
  it('less-import-explicit-extension-edge', async () => {
    await runCase('less-import-explicit-extension-edge');
  });
  it('less-import-bare-path-next-to-file-edge', async () => {
    await runCase('less-import-bare-path-next-to-file-edge');
  });
  it('less-import-url-form-edge', async () => {
    await runCase('less-import-url-form-edge');
  });
  it('less-import-quoted-url-edge', async () => {
    await runCase('less-import-quoted-url-edge');
  });
  it('less-import-escaped-string-edge', async () => {
    await runCase('less-import-escaped-string-edge');
  });
  it('less-import-single-quotes-edge', async () => {
    await runCase('less-import-single-quotes-edge');
  });
  it('less-import-reference-edge', async () => {
    await runCase('less-import-reference-edge');
  });
  it('less-import-options-list-edge', async () => {
    await runCase('less-import-options-list-edge');
  });
  it('less-import-multiple-foreign-extension-edge', async () => {
    await runCase('less-import-multiple-foreign-extension-edge');
  });
  it('less-import-inline-css-edge', async () => {
    await runCase('less-import-inline-css-edge');
  });
  it('less-import-less-option-css-file-edge', async () => {
    await runCase('less-import-less-option-css-file-edge');
  });
  it('less-import-digit-suffix-appends-less-edge', async () => {
    await runCase('less-import-digit-suffix-appends-less-edge');
  });
  it('less-import-version-suffix-appends-less-edge', async () => {
    await runCase('less-import-version-suffix-appends-less-edge');
  });
  it('less-import-query-dropped-edge', async () => {
    await runCase('less-import-query-dropped-edge');
  });
  it('less-import-media-condition-edge', async () => {
    await runCase('less-import-media-condition-edge');
  });
  it('less-import-inside-rule-edge', async () => {
    await runCase('less-import-inside-rule-edge');
  });
  it('less-import-inside-media-edge', async () => {
    await runCase('less-import-inside-media-edge');
  });
  it('less-import-in-uncalled-mixin-edge', async () => {
    await runCase('less-import-in-uncalled-mixin-edge');
  });
  it('less-import-in-false-guard-edge', async () => {
    await runCase('less-import-in-false-guard-edge');
  });
  it('less-import-after-rules-edge', async () => {
    await runCase('less-import-after-rules-edge');
  });
  it('less-import-comment-between-edge', async () => {
    await runCase('less-import-comment-between-edge');
  });
  it('less-import-nested-relative-to-importer-edge', async () => {
    await runCase('less-import-nested-relative-to-importer-edge');
  });
  it('less-import-crlf-bom-edge', async () => {
    await runCase('less-import-crlf-bom-edge');
  });
  it('less-import-twice-both-lines-edge', async () => {
    await runCase('less-import-twice-both-lines-edge');
  });
  it('less-import-less-beside-css-edge', async () => {
    await runCase('less-import-less-beside-css-edge');
  });
  it('less-import-variable-path-silence', async () => {
    await runCase('less-import-variable-path-silence');
  });
  it('less-import-variable-single-definition-silence', async () => {
    await runCase('less-import-variable-single-definition-silence');
  });
  it('less-import-lookup-in-path-silence', async () => {
    await runCase('less-import-lookup-in-path-silence');
  });
  it('less-import-line-comment-silence', async () => {
    await runCase('less-import-line-comment-silence');
  });
  it('less-import-block-comment-silence', async () => {
    await runCase('less-import-block-comment-silence');
  });
  it('less-import-in-string-silence', async () => {
    await runCase('less-import-in-string-silence');
  });
  it('less-import-variable-named-import-silence', async () => {
    await runCase('less-import-variable-named-import-silence');
  });
  it('less-import-no-space-silence', async () => {
    await runCase('less-import-no-space-silence');
  });
  it('less-import-sass-partial-silence', async () => {
    await runCase('less-import-sass-partial-silence');
  });
  it('less-import-wrong-case-silence', async () => {
    await runCase('less-import-wrong-case-silence');
  });
  it('less-import-only-in-cwd-silence', async () => {
    await runCase('less-import-only-in-cwd-silence');
  });
  it('less-import-only-in-paths-silence', async () => {
    await runCase('less-import-only-in-paths-silence');
  });
  it('less-import-npm-plugin-silence', async () => {
    await runCase('less-import-npm-plugin-silence');
  });
  it('less-import-node-modules-path-silence', async () => {
    await runCase('less-import-node-modules-path-silence');
  });
  it('less-import-remote-silence', async () => {
    await runCase('less-import-remote-silence');
  });
  it('less-import-protocol-relative-silence', async () => {
    await runCase('less-import-protocol-relative-silence');
  });
  it('less-import-absolute-silence', async () => {
    await runCase('less-import-absolute-silence');
  });
  it('less-import-glob-silence', async () => {
    await runCase('less-import-glob-silence');
  });
  it('less-import-magento-module-silence', async () => {
    await runCase('less-import-magento-module-silence');
  });
  it('less-magento-import-comment-silence', async () => {
    await runCase('less-magento-import-comment-silence');
  });
  it('less-import-theme-choice-silence', async () => {
    await runCase('less-import-theme-choice-silence');
  });
  it('less-css-import-next-to-file-edge', async () => {
    await runCase('less-css-import-next-to-file-edge');
  });
  it('less-css-option-less-file-edge', async () => {
    await runCase('less-css-option-less-file-edge');
  });
  it('less-variable-from-imported-file-silence', async () => {
    await runCase('less-variable-from-imported-file-silence');
  });
  it('less-mixin-call-imported-silence', async () => {
    await runCase('less-mixin-call-imported-silence');
  });
  it('less-extend-imported-class-silence', async () => {
    await runCase('less-extend-imported-class-silence');
  });
  it('less-namespace-call-silence', async () => {
    await runCase('less-namespace-call-silence');
  });
  it('less-variable-from-sibling-silence', async () => {
    await runCase('less-variable-from-sibling-silence');
  });
  it('less-variable-defined-twice-silence', async () => {
    await runCase('less-variable-defined-twice-silence');
  });
  it('less-class-same-name-as-mixin-silence', async () => {
    await runCase('less-class-same-name-as-mixin-silence');
  });
  it('less-detached-call-parameter-silence', async () => {
    await runCase('less-detached-call-parameter-silence');
  });
  it('less-damaged-file-import-survives-edge', async () => {
    await runCase('less-damaged-file-import-survives-edge');
  });
  it('less-import-dotted-lowercase-name-edge', async () => {
    await runCase('less-import-dotted-lowercase-name-edge');
  });
  it('less-import-dotted-name-exact-file-first-edge', async () => {
    await runCase('less-import-dotted-name-exact-file-first-edge');
  });
  it('less-import-extensionless-css-edge', async () => {
    await runCase('less-import-extensionless-css-edge');
  });
  it('less-import-less-before-css-edge', async () => {
    await runCase('less-import-less-before-css-edge');
  });
  it('less-import-folder-index-edge', async () => {
    await runCase('less-import-folder-index-edge');
  });
  it('less-import-inline-extension-added-edge', async () => {
    await runCase('less-import-inline-extension-added-edge');
  });
  it('less-import-percent-literal-edge', async () => {
    await runCase('less-import-percent-literal-edge');
  });
  it('less-import-after-commented-value-edge', async () => {
    await runCase('less-import-after-commented-value-edge');
  });
  it('less-import-percent-not-decoded-silence', async () => {
    await runCase('less-import-percent-not-decoded-silence');
  });
  it('less-import-in-commented-value-silence', async () => {
    await runCase('less-import-in-commented-value-silence');
  });
  it('less-css-import-no-space-edge', async () => {
    await runCase('less-css-import-no-space-edge');
  });
  it('less-css-import-after-rules-edge', async () => {
    await runCase('less-css-import-after-rules-edge');
  });
  it('less-css-import-inside-rule-silence', async () => {
    await runCase('less-css-import-inside-rule-silence');
  });
  it('less-import-bare-file-beside-silence', async () => {
    await runCase('less-import-bare-file-beside-silence');
  });
  it('less-import-upper-case-css-ending-edge', async () => {
    await runCase('less-import-upper-case-css-ending-edge');
  });
  it('less-import-inline-exact-name-edge', async () => {
    await runCase('less-import-inline-exact-name-edge');
  });
  it('less-import-path-out-of-repository-silence', async () => {
    await runCase('less-import-path-out-of-repository-silence');
  });
  it('less-css-import-in-mixin-silence', async () => {
    await runCase('less-css-import-in-mixin-silence');
  });
  it('less-css-import-reference-silence', async () => {
    await runCase('less-css-import-reference-silence');
  });
  it('less-css-import-escaped-silence', async () => {
    await runCase('less-css-import-escaped-silence');
  });
  it('less-import-layer-takes-css-edge', async () => {
    await runCase('less-import-layer-takes-css-edge');
  });
  it('less-import-layer-without-css-silence', async () => {
    await runCase('less-import-layer-without-css-silence');
  });
  it('less-import-dollar-brace-silence', async () => {
    await runCase('less-import-dollar-brace-silence');
  });
  it('less-import-upper-case-word-silence', async () => {
    await runCase('less-import-upper-case-word-silence');
  });
  it('less-import-trailing-slash-folder-edge', async () => {
    await runCase('less-import-trailing-slash-folder-edge');
  });
  it('less-import-options-no-space-silence', async () => {
    await runCase('less-import-options-no-space-silence');
  });
  it('less-import-layer-in-list-edge', async () => {
    await runCase('less-import-layer-in-list-edge');
  });
  it('less-css-import-escaped-url-edge', async () => {
    await runCase('less-css-import-escaped-url-edge');
  });
  it('less-import-url-space-behind-silence', async () => {
    await runCase('less-import-url-space-behind-silence');
  });
  it('less-import-after-unread-selector-edge', async () => {
    await runCase('less-import-after-unread-selector-edge');
  });
  it('less-import-folder-missing-field-index-edge', async () => {
    await runCase('less-import-folder-missing-field-index-edge');
  });
  it('less-import-folder-main-script-silence', async () => {
    await runCase('less-import-folder-main-script-silence');
  });
  it('less-import-tilde-name-beside-silence', async () => {
    await runCase('less-import-tilde-name-beside-silence');
  });
  it('less-import-tilde-path-beside-edge', async () => {
    await runCase('less-import-tilde-path-beside-edge');
  });
  it('less-css-import-value-name-silence', async () => {
    await runCase('less-css-import-value-name-silence');
  });
});
