import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

// The cases under reference/relations/less/ of the addresses in values, of CSS Modules and of Tailwind.
describe('Less name resolution: addresses in values, CSS Modules and Tailwind', () => {
  it('less-composes-escaped-string-silence', () => runCase('less-composes-escaped-string-silence'));
  it('less-composes-from-edge', () => runCase('less-composes-from-edge'));
  it('less-image-set-string-edge', () => runCase('less-image-set-string-edge'));
  it('less-tailwind-config-edge', () => runCase('less-tailwind-config-edge'));
  it('less-tailwind-reference-edge', () => runCase('less-tailwind-reference-edge'));
  it('less-url-custom-property-silence', () => runCase('less-url-custom-property-silence'));
  it('less-url-data-silence', () => runCase('less-url-data-silence'));
  it('less-url-escaped-string-edge', () => runCase('less-url-escaped-string-edge'));
  it('less-url-formatted-silence', () => runCase('less-url-formatted-silence'));
  it('less-url-fragment-silence', () => runCase('less-url-fragment-silence'));
  it('less-url-in-detached-ruleset-edge', () => runCase('less-url-in-detached-ruleset-edge'));
  it('less-url-in-line-comment-silence', () => runCase('less-url-in-line-comment-silence'));
  it('less-url-in-map-edge', () => runCase('less-url-in-map-edge'));
  it('less-url-in-mixin-argument-edge', () => runCase('less-url-in-mixin-argument-edge'));
  it('less-url-in-parameter-default-edge', () => runCase('less-url-in-parameter-default-edge'));
  it('less-url-in-selector-silence', () => runCase('less-url-in-selector-silence'));
  it('less-url-in-value-comment-silence', () => runCase('less-url-in-value-comment-silence'));
  it('less-url-in-variable-edge', () => runCase('less-url-in-variable-edge'));
  it('less-url-package-asset-edge', () => runCase('less-url-package-asset-edge'));
  it('less-url-property-variable-silence', () => runCase('less-url-property-variable-silence'));
  it('less-url-relative-asset-edge', () => runCase('less-url-relative-asset-edge'));
  it('less-url-remote-silence', () => runCase('less-url-remote-silence'));
  it('less-url-space-inside-silence', () => runCase('less-url-space-inside-silence'));
  it('less-url-unquoted-query-edge', () => runCase('less-url-unquoted-query-edge'));
  it('less-url-variable-silence', () => runCase('less-url-variable-silence'));
  it('less-value-from-edge', () => runCase('less-value-from-edge'));
  it('less-value-from-touching-edge', () => runCase('less-value-from-touching-edge'));
  it('less-value-name-in-address-silence', () => runCase('less-value-name-in-address-silence'));
  it('less-value-over-lines-edge', () => runCase('less-value-over-lines-edge'));
});
