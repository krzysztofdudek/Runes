// The catalogue cases of the styles written inside a page (reference/relations/html/), each run end to end on disk and through a listed view.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('HTML: styles inside a page', () => {
  it('html-style-element-import-and-url-edge', () => runCase('html-style-element-import-and-url-edge'));
  it('html-style-attribute-url-edge', () => runCase('html-style-attribute-url-edge'));
});
