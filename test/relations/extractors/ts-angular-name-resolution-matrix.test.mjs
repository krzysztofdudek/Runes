// The cases of the files an Angular component names: its template and its stylesheets (reference/relations/typescript/ts-angular-*.md and ts-template-url-*.md).
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('MATRIX — the template and the stylesheets of an Angular component', () => {
  it('ts-angular-template-url-edge', () => runCase('ts-angular-template-url-edge'));
  it('ts-angular-template-url-without-dot-slash-edge', () => runCase('ts-angular-template-url-without-dot-slash-edge'));
  it('ts-template-url-outside-component-silence', () => runCase('ts-template-url-outside-component-silence'));
  it('ts-angular-style-url-edge', () => runCase('ts-angular-style-url-edge'));
  it('ts-angular-style-url-other-ending-silence', () => runCase('ts-angular-style-url-other-ending-silence'));
  it('ts-stencil-style-modes-edge', () => runCase('ts-stencil-style-modes-edge'));
});
