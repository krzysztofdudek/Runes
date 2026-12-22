// The comparison with the compiler (test/helpers/conditions-compiler.mjs says what is compared). The rows stand in several files because the test runner runs files side by side and the tests of one file one after another.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { CALL_FORMS, TYPE_FORMS, compareUnderPresets } from '../../helpers/conditions-compiler.mjs';

describe('the conditions Runes enters are the ones the compiler enters', () => {
  it('for a tsconfig that extends an installed preset, over a package whose entry holds a node key (four of the seven entries): the same, with node read together with the branch each resolution enters', async () => {
    const mismatches = [];
    const count = { compared: 0, fixed: 0, decided: 0, open: 0 };
    for (const entry of [
      { node: './a.d.ts', default: './b.d.ts' },
      { default: './b.d.ts', node: './a.d.ts' },
      { node: { import: './a.d.ts', require: './b.d.ts' }, default: './c.d.ts' },
      { node: { import: './a.d.ts' }, default: './b.d.ts' },
    ]) {
      const result = await compareUnderPresets(entry, { static: CALL_FORMS.static, dynamic: CALL_FORMS.dynamic, require: CALL_FORMS.require, importEquals: TYPE_FORMS.importEquals });
      mismatches.push(...result.mismatches);
      for (const key of Object.keys(count)) count[key] += result.count[key];
    }
    expect(mismatches).toEqual([]);
    // 4 entries x 11 own option sets x 48 rows, each under 18 presets. The rows that stay open are those of a config that sets no module and no Node resolution, where the presets the compiler accepts name different files.
    expect(count).toEqual({ compared: 4 * 11 * 48 * 18, fixed: 4 * 11 * 22, decided: 1994, open: 118 });
  });
});
