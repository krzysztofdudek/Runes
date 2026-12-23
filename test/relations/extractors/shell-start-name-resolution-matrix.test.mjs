import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

// The cases under reference/relations/bash/ and zsh/ of where a path starts when the start is known.
describe('Shell name resolution: where a path starts when the start is known', () => {
  it('bash-dot-dirname-zero-edge', () => runCase('bash-dot-dirname-zero-edge'));
  it('bash-intra-node-source-silence', () => runCase('bash-intra-node-source-silence'));
  it('bash-run-local-of-two-functions-edge', () => runCase('bash-run-local-of-two-functions-edge'));
  it('bash-source-anchored-missing-file-silence', () => runCase('bash-source-anchored-missing-file-silence'));
  it('bash-source-backtick-dirname-edge', () => runCase('bash-source-backtick-dirname-edge'));
  it('bash-source-bash-source-default-zero-edge', () => runCase('bash-source-bash-source-default-zero-edge'));
  it('bash-source-bash-source-dirname-edge', () => runCase('bash-source-bash-source-dirname-edge'));
  it('bash-source-cd-pwd-variable-edge', () => runCase('bash-source-cd-pwd-variable-edge'));
  it('bash-source-dirname-double-dash-edge', () => runCase('bash-source-dirname-double-dash-edge'));
  it('bash-source-escapes-repository-silence', () => runCase('bash-source-escapes-repository-silence'));
  it('bash-source-git-toplevel-edge', () => runCase('bash-source-git-toplevel-edge'));
  it('bash-source-readlink-edge', () => runCase('bash-source-readlink-edge'));
  it('bash-source-symlink-loop-edge', () => runCase('bash-source-symlink-loop-edge'));
  it('bash-source-suffix-removal-edge', () => runCase('bash-source-suffix-removal-edge'));
  it('bash-source-variable-chain-edge', () => runCase('bash-source-variable-chain-edge'));
  it('bash-source-variable-from-program-silence', () => runCase('bash-source-variable-from-program-silence'));
  it('bash-source-variable-given-twice-in-order-edge', () => runCase('bash-source-variable-given-twice-in-order-edge'));
  it('bash-source-variable-in-guard-edge', () => runCase('bash-source-variable-in-guard-edge'));
  it('bash-source-variable-moved-in-loop-silence', () => runCase('bash-source-variable-moved-in-loop-silence'));
  it('bash-source-variable-of-top-level-in-function-edge', () => runCase('bash-source-variable-of-top-level-in-function-edge'));
  it('bash-source-variable-set-in-branch-silence', () => runCase('bash-source-variable-set-in-branch-silence'));
  it('bash-source-variable-unquoted-suffix-edge', () => runCase('bash-source-variable-unquoted-suffix-edge'));
  it('bash-source-variable-with-two-values-in-function-silence', () => runCase('bash-source-variable-with-two-values-in-function-silence'));
  it('bash-source-zero-in-library-silence', () => runCase('bash-source-zero-in-library-silence'));
  it('zsh-source-modifier-dir-edge', () => runCase('zsh-source-modifier-dir-edge'));
  it('zsh-source-zero-in-function-silence', () => runCase('zsh-source-zero-in-function-silence'));
});
