import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

// The cases under reference/relations/css/ of url(), src() and image-set().
describe('CSS name resolution: images and fonts', () => {
  it('css-attribute-selector-path-silence', () => runCase('css-attribute-selector-path-silence'));
  it('css-color-profile-src-edge', () => runCase('css-color-profile-src-edge'));
  it('css-image-set-string-edge', () => runCase('css-image-set-string-edge'));
  it('css-namespace-url-silence', () => runCase('css-namespace-url-silence'));
  it('css-src-function-string-edge', () => runCase('css-src-function-string-edge'));
  it('css-url-after-line-comment-silence', () => runCase('css-url-after-line-comment-silence'));
  it('css-url-alias-beside-folder-edge', () => runCase('css-url-alias-beside-folder-edge'));
  it('css-url-alias-beside-folder-two-tools-edge', () => runCase('css-url-alias-beside-folder-two-tools-edge'));
  it('css-url-alias-of-one-tool-beside-folder-silence', () => runCase('css-url-alias-of-one-tool-beside-folder-silence'));
  it('css-url-bare-missing-silence', () => runCase('css-url-bare-missing-silence'));
  it('css-url-comment-inside-silence', () => runCase('css-url-comment-inside-silence'));
  it('css-url-custom-property-same-folder-silence', () => runCase('css-url-custom-property-same-folder-silence'));
  it('css-url-custom-property-used-elsewhere-silence', () => runCase('css-url-custom-property-used-elsewhere-silence'));
  it('css-url-data-silence', () => runCase('css-url-data-silence'));
  it('css-url-dead-supports-edge', () => runCase('css-url-dead-supports-edge'));
  it('css-url-escaped-space-edge', () => runCase('css-url-escaped-space-edge'));
  it('css-url-font-face-src-list-edge', () => runCase('css-url-font-face-src-list-edge'));
  it('css-url-fragment-only-silence', () => runCase('css-url-fragment-only-silence'));
  it('css-url-in-string-silence', () => runCase('css-url-in-string-silence'));
  it('css-url-in-supports-condition-silence', () => runCase('css-url-in-supports-condition-silence'));
  it('css-url-in-var-fallback-edge', () => runCase('css-url-in-var-fallback-edge'));
  it('css-url-malformed-percent-edge', () => runCase('css-url-malformed-percent-edge'));
  it('css-url-missing-file-unfollowed-silence', () => runCase('css-url-missing-file-unfollowed-silence'));
  it('css-url-nested-rule-edge', () => runCase('css-url-nested-rule-edge'));
  it('css-url-overridden-declaration-edge', () => runCase('css-url-overridden-declaration-edge'));
  it('css-url-parcel-pipeline-silence', () => runCase('css-url-parcel-pipeline-silence'));
  it('css-url-property-initial-value-silence', () => runCase('css-url-property-initial-value-silence'));
  it('css-url-query-iefix-edge', () => runCase('css-url-query-iefix-edge'));
  it('css-url-query-only-silence', () => runCase('css-url-query-only-silence'));
  it('css-url-quoted-with-space-edge', () => runCase('css-url-quoted-with-space-edge'));
  it('css-url-remote-outside-silence', () => runCase('css-url-remote-outside-silence'));
  it('css-url-root-absolute-edge', () => runCase('css-url-root-absolute-edge'));
  it('css-url-root-absolute-public-edge', () => runCase('css-url-root-absolute-public-edge'));
  it('css-url-source-map-comment-silence', () => runCase('css-url-source-map-comment-silence'));
  it('css-url-svg-fragment-edge', () => runCase('css-url-svg-fragment-edge'));
  it('css-url-unquoted-edge', () => runCase('css-url-unquoted-edge'));
  it('css-url-unquoted-space-silence', () => runCase('css-url-unquoted-space-silence'));
  it('css-url-vite-alias-edge', () => runCase('css-url-vite-alias-edge'));
  it('css-url-with-var-silence', () => runCase('css-url-with-var-silence'));
  it('css-url-workspace-package-asset-edge', () => runCase('css-url-workspace-package-asset-edge'));
  it('css-url-value-name-silence', async () => {
    await runCase('css-url-value-name-silence');
  });
});
