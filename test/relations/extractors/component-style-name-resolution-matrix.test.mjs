// The cases of the styles inside Vue and Svelte components (reference/relations/{css,scss}/*-vue-*.md and *-svelte-*.md).
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('MATRIX — the styles of a component', () => {
  it('css-vue-style-import-edge', () => runCase('css-vue-style-import-edge'));
  it('css-svelte-style-import-edge', () => runCase('css-svelte-style-import-edge'));
  it('css-vue-style-src-edge', () => runCase('css-vue-style-src-edge'));
  it('css-vue-second-style-import-edge', () => runCase('css-vue-second-style-import-edge'));
  it('css-vue-style-less-silence', () => runCase('css-vue-style-less-silence'));
  it('css-vue-commented-style-silence', () => runCase('css-vue-commented-style-silence'));
  it('scss-vue-style-use-edge', () => runCase('scss-vue-style-use-edge'));
  it('scss-vue-style-and-script-edge', () => runCase('scss-vue-style-and-script-edge'));
});
