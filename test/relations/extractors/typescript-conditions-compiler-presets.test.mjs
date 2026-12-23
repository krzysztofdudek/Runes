// The comparison with the compiler (test/helpers/conditions-compiler.mjs says what is compared). The rows stand in several files because the test runner runs files side by side and the tests of one file one after another.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { CALL_FORMS, PRESET_FORMS, IMPORT_FIRST, REQUIRE_FIRST, compareUnderPresets } from '../../helpers/conditions-compiler.mjs';

describe('the conditions Runes enters are the ones the compiler enters', () => {
  it('for a tsconfig that extends an installed preset, over a package with an import and a require branch: the compiler\'s answer with the preset read; without it, the one answer of the presets the compiler accepts, else the first listed target', async () => {
    const mismatches = [];
    const count = { compared: 0, fixed: 0, decided: 0, open: 0 };
    for (const entry of [IMPORT_FIRST, REQUIRE_FIRST]) {
      const result = await compareUnderPresets(entry, PRESET_FORMS);
      mismatches.push(...result.mismatches);
      for (const key of Object.keys(count)) count[key] += result.count[key];
    }
    expect(mismatches).toEqual([]);
    // 2 orders x 11 own option sets x 56 rows (file kind, package type, form), each under 18 presets. Of the 56, the file kind or the call form fixes the branch in 24; the other 32 stay open only where the config sets no module and no Node resolution ({} and moduleResolution bundler), and everywhere else the config's own setting decides them.
    expect(count).toEqual({ compared: 2 * 11 * 56 * 18, fixed: 2 * 11 * 24, decided: 2 * (11 * 24 + 9 * 32), open: 2 * 2 * 32 });
  });
  it('for a tsconfig that unsets with null what an installed preset may set', async () => {
    const mismatches = [];
    let compared = 0;
    for (const entry of [REQUIRE_FIRST, { node: './a.d.ts', default: './b.d.ts' }]) {
      const result = await compareUnderPresets(entry, CALL_FORMS, [{ module: null }, { moduleResolution: null }, { module: null, moduleResolution: null }, { module: null, moduleResolution: 'node16' }, { target: null }]);
      mismatches.push(...result.mismatches);
      compared += result.count.compared;
    }
    expect(mismatches).toEqual([]);
    expect(compared).toBeGreaterThanOrEqual(2 * 5 * 40 * 18 * 0.95);
  });
});
