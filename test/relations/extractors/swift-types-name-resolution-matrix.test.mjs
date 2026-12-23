// The cases of the group "types" of Swift in the catalogue.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

describe('swift types: reference cases', () => {
  it('swift-static-member-in-extension-file-edge', async () => { await runCase('swift-static-member-in-extension-file-edge'); });
  it('swift-extension-nested-type-key-edge', async () => { await runCase('swift-extension-nested-type-key-edge'); });
  it('swift-extension-of-library-type-nested-edge', async () => { await runCase('swift-extension-of-library-type-nested-edge'); });
  it('swift-nested-type-before-top-level-edge', async () => { await runCase('swift-nested-type-before-top-level-edge'); });
  it('swift-dotted-extension-does-not-open-outer-edge', async () => { await runCase('swift-dotted-extension-does-not-open-outer-edge'); });
  it('swift-inherited-nested-type-edge', async () => { await runCase('swift-inherited-nested-type-edge'); });
  it('swift-protocol-typealias-after-top-level-edge', async () => { await runCase('swift-protocol-typealias-after-top-level-edge'); });
  it('swift-typealias-edge', async () => { await runCase('swift-typealias-edge'); });
  it('swift-typealias-named-as-its-target-edge', async () => { await runCase('swift-typealias-named-as-its-target-edge'); });
  it('swift-extension-sees-generic-parameter-silence', async () => { await runCase('swift-extension-sees-generic-parameter-silence'); });
  it('swift-same-name-in-two-if-branches-split-owners-silence', async () => { await runCase('swift-same-name-in-two-if-branches-split-owners-silence'); });
  it('swift-damaged-file-declaration-unknown-silence', async () => { await runCase('swift-damaged-file-declaration-unknown-silence'); });
  it('swift-extension-where-generic-parameter-silence', async () => { await runCase('swift-extension-where-generic-parameter-silence'); });
  it('swift-extension-of-library-type-generic-parameter-silence', async () => { await runCase('swift-extension-of-library-type-generic-parameter-silence'); });
  it('swift-associated-type-in-protocol-extension-silence', async () => { await runCase('swift-associated-type-in-protocol-extension-silence'); });
  it('swift-associated-type-through-composition-alias-edge', async () => { await runCase('swift-associated-type-through-composition-alias-edge'); });
  it('swift-header-in-extension-sees-extended-type-edge', async () => { await runCase('swift-header-in-extension-sees-extended-type-edge'); });
  it('swift-extension-of-type-from-extension-edge', async () => { await runCase('swift-extension-of-type-from-extension-edge'); });
  it('swift-library-extension-nested-type-bare-name-edge', async () => { await runCase('swift-library-extension-nested-type-bare-name-edge'); });
  it('swift-local-type-member-shadows-type-silence', async () => { await runCase('swift-local-type-member-shadows-type-silence'); });
  it('swift-enclosing-type-past-library-supertype-edge', async () => { await runCase('swift-enclosing-type-past-library-supertype-edge'); });
  it('swift-external-supertype-member-trap', async () => { await runCase('swift-external-supertype-member-trap'); });
  it('swift-supertype-without-such-name-edge', async () => { await runCase('swift-supertype-without-such-name-edge'); });
  it('swift-supertype-with-such-name-silence', async () => { await runCase('swift-supertype-with-such-name-silence'); });
  it('swift-top-level-after-error-silence', async () => { await runCase('swift-top-level-after-error-silence'); });
  it('swift-name-in-error-text-silence', async () => { await runCase('swift-name-in-error-text-silence'); });
  it('swift-protocol-alias-in-expression-edge', async () => { await runCase('swift-protocol-alias-in-expression-edge'); });
  it('swift-extension-of-library-type-nested-name-trap', async () => { await runCase('swift-extension-of-library-type-nested-name-trap'); });
});
