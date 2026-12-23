// The catalogue cases of Less in the components of Vue and Svelte and in pages (reference/relations/{less,html}/), each run end to end on disk and through a listed view.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('MATRIX — Less in components and pages', () => {
  it('less-import-vue-style-edge', () => runCase('less-import-vue-style-edge'));
  it('less-svelte-style-import-edge', () => runCase('less-svelte-style-import-edge'));
  it('less-vue-style-src-edge', () => runCase('less-vue-style-src-edge'));
  it('less-vue-style-and-script-edge', () => runCase('less-vue-style-and-script-edge'));
  it('less-vue-style-url-edge', () => runCase('less-vue-style-url-edge'));
  it('html-link-stylesheet-less-edge', () => runCase('html-link-stylesheet-less-edge'));
  it('html-link-type-text-less-edge', () => runCase('html-link-type-text-less-edge'));
  it('html-link-type-text-x-less-edge', () => runCase('html-link-type-text-x-less-edge'));
  it('html-style-type-text-less-silence', () => runCase('html-style-type-text-less-silence'));
});
