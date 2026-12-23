import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

// The cases under reference/relations/bash/ and zsh/ of one file in the project.
describe('Shell name resolution: one file in the project', () => {
  it('bash-bats-cd-stays-in-its-test-edge', () => runCase('bash-bats-cd-stays-in-its-test-edge'));
  it('bash-cd-after-command-that-may-fail-silence', () => runCase('bash-cd-after-command-that-may-fail-silence'));
  it('bash-cd-in-branch-silence', () => runCase('bash-cd-in-branch-silence'));
  it('bash-cd-in-loop-silence', () => runCase('bash-cd-in-loop-silence'));
  it('bash-cd-in-subshell-keeps-directory-edge', () => runCase('bash-cd-in-subshell-keeps-directory-edge'));
  it('bash-cd-variable-with-folder-edge', () => runCase('bash-cd-variable-with-folder-edge'));
  it('bash-dot-bare-name-after-computed-cd-silence', () => runCase('bash-dot-bare-name-after-computed-cd-silence'));
  it('bash-dot-bare-name-edge', () => runCase('bash-dot-bare-name-edge'));
  it('bash-dot-relative-after-cd-edge', () => runCase('bash-dot-relative-after-cd-edge'));
  it('bash-dot-relative-after-computed-cd-edge', () => runCase('bash-dot-relative-after-computed-cd-edge'));
  it('bash-dot-relative-beside-edge', () => runCase('bash-dot-relative-beside-edge'));
  it('bash-dot-relative-both-places-silence', () => runCase('bash-dot-relative-both-places-silence'));
  it('bash-dot-relative-from-root-edge', () => runCase('bash-dot-relative-from-root-edge'));
  it('bash-dot-relative-one-place-of-many-files-silence', () => runCase('bash-dot-relative-one-place-of-many-files-silence'));
  it('bash-pushd-popd-edge', () => runCase('bash-pushd-popd-edge'));
  it('bash-run-bare-name-elsewhere-silence', () => runCase('bash-run-bare-name-elsewhere-silence'));
  it('bash-run-own-name-silence', () => runCase('bash-run-own-name-silence'));
  it('bash-run-own-path-one-file-silence', () => runCase('bash-run-own-path-one-file-silence'));
  it('bash-source-after-cd-script-dir-edge', () => runCase('bash-source-after-cd-script-dir-edge'));
  it('bash-source-bare-name-both-places-silence', () => runCase('bash-source-bare-name-both-places-silence'));
  it('bash-source-bare-name-edge', () => runCase('bash-source-bare-name-edge'));
  it('bash-source-bare-name-namesake-elsewhere-edge', () => runCase('bash-source-bare-name-namesake-elsewhere-edge'));
  it('bash-source-command-output-silence', () => runCase('bash-source-command-output-silence'));
  it('bash-source-in-function-after-cd-silence', () => runCase('bash-source-in-function-after-cd-silence'));
  it('bash-source-pwd-variable-both-places-silence', () => runCase('bash-source-pwd-variable-both-places-silence'));
  it('bash-source-relative-third-place-edge', () => runCase('bash-source-relative-third-place-edge'));
  it('bash-source-unknown-variable-edge', () => runCase('bash-source-unknown-variable-edge'));
  it('bash-source-variable-assigned-twice-edge', () => runCase('bash-source-variable-assigned-twice-edge'));
  it('bash-source-variable-assigned-twice-two-files-silence', () => runCase('bash-source-variable-assigned-twice-two-files-silence'));
  it('bash-source-variable-bare-name-silence', () => runCase('bash-source-variable-bare-name-silence'));
  it('bash-source-variable-environment-default-edge', () => runCase('bash-source-variable-environment-default-edge'));
  it('bash-source-variable-many-files-silence', () => runCase('bash-source-variable-many-files-silence'));
  it('bash-source-variable-one-file-beside-same-name-edge', () => runCase('bash-source-variable-one-file-beside-same-name-edge'));
});
