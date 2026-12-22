// The catalogue cases of which file an address of a page names (reference/relations/html/), each run end to end on disk and through a listed view.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('HTML: which file an address names', () => {
  it('html-srcset-two-candidates-edge', () => runCase('html-srcset-two-candidates-edge'));
  it('html-srcset-comma-inside-url-silence', () => runCase('html-srcset-comma-inside-url-silence'));
  it('html-srcset-data-url-silence', () => runCase('html-srcset-data-url-silence'));
  it('html-srcset-trailing-comma-edge', () => runCase('html-srcset-trailing-comma-edge'));
  it('html-query-and-fragment-stripped-edge', () => runCase('html-query-and-fragment-stripped-edge'));
  it('html-percent-encoded-path-edge', () => runCase('html-percent-encoded-path-edge'));
  it('html-character-reference-in-url-edge', () => runCase('html-character-reference-in-url-edge'));
  it('html-ampersand-in-query-edge', () => runCase('html-ampersand-in-query-edge'));
  it('html-url-surrounded-by-spaces-edge', () => runCase('html-url-surrounded-by-spaces-edge'));
  it('html-backslash-path-edge', () => runCase('html-backslash-path-edge'));
  it('html-duplicate-attribute-first-wins-edge', () => runCase('html-duplicate-attribute-first-wins-edge'));
  it('html-wrong-case-silence', () => runCase('html-wrong-case-silence'));
  it('html-no-extension-added-silence', () => runCase('html-no-extension-added-silence'));
  it('html-no-directory-index-for-script-silence', () => runCase('html-no-directory-index-for-script-silence'));
  it('html-missing-file-silence', () => runCase('html-missing-file-silence'));
  it('html-path-above-repository-silence', () => runCase('html-path-above-repository-silence'));
  it('html-node-modules-path-silence', () => runCase('html-node-modules-path-silence'));
  it('html-absolute-and-scheme-relative-url-silence', () => runCase('html-absolute-and-scheme-relative-url-silence'));
  it('html-data-blob-javascript-mailto-silence', () => runCase('html-data-blob-javascript-mailto-silence'));
  it('html-preconnect-and-dns-prefetch-silence', () => runCase('html-preconnect-and-dns-prefetch-silence'));
  it('html-windows-drive-path-silence', () => runCase('html-windows-drive-path-silence'));
});
