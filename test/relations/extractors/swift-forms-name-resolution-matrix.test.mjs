// The cases of the group "forms" of Swift in the catalogue.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('swift forms: reference cases', () => {
  it('swift-macro-declaration-names-implementation-edge', async () => { await runCase('swift-macro-declaration-names-implementation-edge'); });
  it('swift-macro-expansion-edge', async () => { await runCase('swift-macro-expansion-edge'); });
  it('swift-environment-key-path-edge', async () => { await runCase('swift-environment-key-path-edge'); });
  it('swift-member-added-to-library-type-edge', async () => { await runCase('swift-member-added-to-library-type-edge'); });
  it('swift-member-added-to-library-type-hidden-silence', async () => { await runCase('swift-member-added-to-library-type-hidden-silence'); });
  it('swift-attached-macro-edge', async () => { await runCase('swift-attached-macro-edge'); });
  it('swift-macro-of-imported-module-edge', async () => { await runCase('swift-macro-of-imported-module-edge'); });
  it('swift-function-added-to-library-type-silence', async () => { await runCase('swift-function-added-to-library-type-silence'); });
});
