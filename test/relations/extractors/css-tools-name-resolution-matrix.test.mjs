import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

// The cases under reference/relations/css/ of where the build tools look: endings, folders, /, ~, aliases and packages of the repository.
describe('CSS name resolution: where tools look', () => {
  it('css-import-alias-beside-folder-silence', () => runCase('css-import-alias-beside-folder-silence'));
  it('css-import-directory-index-edge', () => runCase('css-import-directory-index-edge'));
  it('css-import-directory-style-field-ambiguous-silence', () => runCase('css-import-directory-style-field-ambiguous-silence'));
  it('css-import-exact-file-beats-extension-edge', () => runCase('css-import-exact-file-beats-extension-edge'));
  it('css-import-extensionless-edge', () => runCase('css-import-extensionless-edge'));
  it('css-import-file-beats-directory-edge', () => runCase('css-import-file-beats-directory-edge'));
  it('css-import-file-vs-dependency-silence', () => runCase('css-import-file-vs-dependency-silence'));
  it('css-import-folder-vs-package-silence', () => runCase('css-import-folder-vs-package-silence'));
  it('css-import-glob-silence', () => runCase('css-import-glob-silence'));
  it('css-import-installed-package-outside-silence', () => runCase('css-import-installed-package-outside-silence'));
  it('css-import-no-partial-underscore-silence', () => runCase('css-import-no-partial-underscore-silence'));
  it('css-import-npm-scheme-outside-silence', () => runCase('css-import-npm-scheme-outside-silence'));
  it('css-import-package-imports-map-edge', () => runCase('css-import-package-imports-map-edge'));
  it('css-import-postcss-path-option-silence', () => runCase('css-import-postcss-path-option-silence'));
  it('css-import-public-dir-set-silence', () => runCase('css-import-public-dir-set-silence'));
  it('css-import-relative-file-vs-package-silence', () => runCase('css-import-relative-file-vs-package-silence'));
  it('css-import-root-absolute-edge', () => runCase('css-import-root-absolute-edge'));
  it('css-import-root-absolute-from-configuration-edge', () => runCase('css-import-root-absolute-from-configuration-edge'));
  it('css-import-root-absolute-public-ambiguous-silence', () => runCase('css-import-root-absolute-public-ambiguous-silence'));
  it('css-import-tailwind-outside-silence', () => runCase('css-import-tailwind-outside-silence'));
  it('css-import-tilde-package-edge', () => runCase('css-import-tilde-package-edge'));
  it('css-import-tilde-slash-root-edge', () => runCase('css-import-tilde-slash-root-edge'));
  it('css-import-tsconfig-paths-edge', () => runCase('css-import-tsconfig-paths-edge'));
  it('css-import-tsconfig-paths-under-vite-silence', () => runCase('css-import-tsconfig-paths-under-vite-silence'));
  it('css-import-unreadable-alias-unfollowed-silence', () => runCase('css-import-unreadable-alias-unfollowed-silence'));
  it('css-import-vite-alias-edge', () => runCase('css-import-vite-alias-edge'));
  it('css-import-workspace-css-field-silence', () => runCase('css-import-workspace-css-field-silence'));
  it('css-import-workspace-exports-style-condition-edge', () => runCase('css-import-workspace-exports-style-condition-edge'));
  it('css-import-workspace-exports-subpath-edge', () => runCase('css-import-workspace-exports-subpath-edge'));
  it('css-import-workspace-package-style-edge', () => runCase('css-import-workspace-package-style-edge'));
  it('css-import-workspace-unexported-subpath-silence', () => runCase('css-import-workspace-unexported-subpath-silence'));
  it('css-import-wrong-case-silence', () => runCase('css-import-wrong-case-silence'));
});
