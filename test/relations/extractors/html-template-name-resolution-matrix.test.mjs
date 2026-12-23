// The catalogue cases of pages that are templates of another tool (reference/relations/html/), each run end to end on disk and through a listed view.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('HTML: templates of other tools', () => {
  it('html-template-expression-url-silence', () => runCase('html-template-expression-url-silence'));
  it('html-create-react-app-public-url-silence', () => runCase('html-create-react-app-public-url-silence'));
  it('html-angular-bound-src-silence', () => runCase('html-angular-bound-src-silence'));
  it('html-django-extends-silence', () => runCase('html-django-extends-silence'));
  it('html-django-relative-extends-silence', () => runCase('html-django-relative-extends-silence'));
  it('html-django-comment-silence', () => runCase('html-django-comment-silence'));
  it('html-preprocessor-include-comment-silence', () => runCase('html-preprocessor-include-comment-silence'));
  it('html-other-template-includes-silence', () => runCase('html-other-template-includes-silence'));
  it('html-thymeleaf-plain-address-edge', () => runCase('html-thymeleaf-plain-address-edge'));
});
