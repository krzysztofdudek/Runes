// The comparison with the compiler (test/helpers/conditions-compiler.mjs says what is compared). The rows stand in several files because the test runner runs files side by side and the tests of one file one after another.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SETTINGS, DEFAULTED_SETTINGS, CALL_FORMS, TYPE_FORMS, ATTRIBUTE_FORMS, EXTENSIONS, PRESET, IMPORT_FIRST, fixture, compare, compilerTargetThroughConfig, runesTargetThroughConfig } from '../../helpers/conditions-compiler.mjs';

describe('the conditions Runes enters are the ones the compiler enters', () => {
  it('for an import statement, a require() call and a dynamic import(), in every module kind, file kind and package type', async () => {
    const { compared, mismatches } = await compare(SETTINGS, EXTENSIONS, CALL_FORMS);
    // 13 module kinds x 16 (file kind, package type) rows x 3 forms, less the 8 rows of TypeScript files whose require() call the compiler does not read as an import.
    expect(compared).toBeGreaterThanOrEqual(Math.floor((13 * 16 * 3 - 13 * 8) * 0.95));
    expect(mismatches).toEqual([]);
  });
  it('for import x = require() and every spelling of an import type, in every module kind', async () => {
    const { compared, mismatches } = await compare(SETTINGS, ['ts', 'tsx', 'cts', 'mts'], TYPE_FORMS);
    // 13 module kinds x 8 (file kind, package type) rows x 25 forms.
    expect(compared).toBeGreaterThanOrEqual(Math.floor(13 * 8 * Object.keys(TYPE_FORMS).length * 0.95));
    expect(mismatches).toEqual([]);
  });
  it('for a type-only import, a type-only re-export and an import type that carry the resolution-mode attribute, in every module kind', async () => {
    const { compared, mismatches } = await compare(SETTINGS, ['ts', 'tsx', 'cts', 'mts'], ATTRIBUTE_FORMS);
    // 13 module kinds x 8 (file kind, package type) rows x the forms.
    expect(compared).toBeGreaterThanOrEqual(Math.floor(13 * 8 * Object.keys(ATTRIBUTE_FORMS).length * 0.95));
    expect(mismatches).toEqual([]);
  });
  it('for the resolution-mode attribute under a tsconfig that leaves the module settings to the defaults', async () => {
    const { compared, mismatches } = await compare(DEFAULTED_SETTINGS, ['ts', 'tsx', 'cts', 'mts'], ATTRIBUTE_FORMS, false);
    // The 4 settings that compute Classic resolve nothing.
    expect(compared).toBe((DEFAULTED_SETTINGS.length - 4) * 8 * Object.keys(ATTRIBUTE_FORMS).length);
    expect(mismatches).toEqual([]);
  });
  it('for a tsconfig that leaves module, moduleResolution or both to the compiler\'s defaults, in every file kind, package type and form', async () => {
    const calls = await compare(DEFAULTED_SETTINGS, EXTENSIONS, CALL_FORMS, false);
    const typeForms = { importEquals: TYPE_FORMS.importEquals, typeofImport: TYPE_FORMS.typeofImport, importType: TYPE_FORMS.importType };
    const types = await compare(DEFAULTED_SETTINGS, ['ts', 'tsx', 'cts', 'mts'], typeForms, false);
    const compared = calls.compared + types.compared;
    const mismatches = [...calls.mismatches, ...types.mismatches];
    // Each setting gives 16 (file kind, package type) rows x 3 call forms, less the 8 require() rows of TypeScript files, plus 8 TypeScript rows x 3 type forms: 64. The 4 settings that compute Classic (amd, umd, system and none alone) resolve nothing.
    expect(compared).toBe((DEFAULTED_SETTINGS.length - 4) * 64);
    expect(mismatches).toEqual([]);
  });
  it('for two layouts seen in the field: a CommonJS app over @tsconfig/node20 that sets module nodenext, and an app over @tsconfig/strictest that sets module preserve', async () => {
    const layouts = [
      { preset: { lib: ['es2023'], module: 'node16', target: 'es2022', strict: true, esModuleInterop: true, skipLibCheck: true, moduleResolution: 'node16' }, own: { module: 'nodenext' }, entry: IMPORT_FIRST, binds: 'cjs.d.ts' },
      { preset: { strict: true, noUncheckedIndexedAccess: true, skipLibCheck: true }, own: { module: 'preserve' }, entry: { node: './node.d.ts', default: './default.d.ts' }, binds: 'default.d.ts' },
    ];
    for (const { preset, own, entry, binds } of layouts) {
      const root = fixture('ts', undefined, entry);
      mkdirSync(path.join(root, path.dirname(PRESET)), { recursive: true });
      writeFileSync(path.join(root, 'app/node_modules/@preset/base/package.json'), '{ "name": "@preset/base" }');
      writeFileSync(path.join(root, PRESET), JSON.stringify({ compilerOptions: preset }));
      writeFileSync(path.join(root, 'app/tsconfig.json'), JSON.stringify({ extends: '@preset/base/tsconfig.json', compilerOptions: own }));
      const compiler = compilerTargetThroughConfig(root, 'ts', CALL_FORMS.static);
      expect(compiler, JSON.stringify(own)).toEqual({ target: binds, accepted: true });
      expect(await runesTargetThroughConfig(root, 'ts', CALL_FORMS.static, true), JSON.stringify(own)).toBe(binds);
      expect(await runesTargetThroughConfig(root, 'ts', CALL_FORMS.static, false), JSON.stringify(own)).toBe(binds);
    }
  });
});
