// Moved from Yggdrasil source/cli/tests/unit/relations/registry.test.ts (vitest) to node:test; the assertions are unchanged.
import { describe, it, expect } from '../helpers/expect.mjs';
import { extractorForLanguage } from '@chrisdudek/runes/relations';

describe('extractor registry', () => {
  it('returns undefined for an unknown language (data grammars too)', () => {
    expect(extractorForLanguage('json')).toBeUndefined();
    expect(extractorForLanguage('yaml')).toBeUndefined();
  });
  it('resolves the TypeScript extractor for ts/tsx/js', () => {
    expect(extractorForLanguage('typescript')).toBeDefined();
    expect(extractorForLanguage('tsx')).toBeDefined();
    expect(extractorForLanguage('javascript')).toBeDefined();
  });
  it('resolves the Kotlin extractor (symbol-table resolved)', () => {
    expect(extractorForLanguage('kotlin')).toBeDefined();
  });
  it('resolves the Rust extractor (crate module-tree resolved)', () => {
    expect(extractorForLanguage('rust')).toBeDefined();
  });
  it('resolves the C extractor for c, and C++ for cpp (quoted #include resolved)', () => {
    expect(extractorForLanguage('c')).toBeDefined();
    expect(extractorForLanguage('cpp')).toBeDefined();
  });
  it('resolves the Ruby extractor (require_relative path + constant symbol-table)', () => {
    expect(extractorForLanguage('ruby')).toBeDefined();
  });
});

describe('the extractor of pages', () => {
  it('declares no key', () => {
    const extractor = extractorForLanguage('html');
    expect([...extractor.languages]).toEqual(['html']);
    expect(extractor.rev).toBe(1);
    expect(extractor.declarations({ path: 'a.html', content: '', tree: undefined, language: 'html' })).toEqual([]);
  });
});

describe('the extractors of stylesheets', () => {
  it('are two, and declare no key', () => {
    for (const language of ['css', 'scss']) {
      const extractor = extractorForLanguage(language);
      expect([...extractor.languages]).toEqual([language]);
      expect(extractor.rev).toBe(1);
      expect(extractor.declarations({ path: `a.${language}`, content: '', tree: undefined, language })).toEqual([]);
    }
  });
});

describe('the extractor of Less', () => {
  it('is registered for less, and declares no key', () => {
    const extractor = extractorForLanguage('less');
    expect([...extractor.languages]).toEqual(['less']);
    expect(extractor.rev).toBe(1);
    expect(extractor.declarations({ path: 'a.less', content: '', tree: undefined, language: 'less' })).toEqual([]);
  });
});

describe('the extractor of shell scripts', () => {
  it('is one for bash and zsh, and declares no key', () => {
    const extractor = extractorForLanguage('bash');
    expect(extractorForLanguage('zsh')).toBe(extractor);
    expect([...extractor.languages]).toEqual(['bash', 'zsh']);
    expect(extractor.rev).toBe(3);
    expect(extractor.declarations({ path: 'a.sh', content: '', tree: undefined, language: 'bash' })).toEqual([]);
  });
});

describe('the extractor of Swift', () => {
  it('is registered for swift', () => {
    const extractor = extractorForLanguage('swift');
    expect([...extractor.languages]).toEqual(['swift']);
    expect(extractor.rev).toBe(1);
  });
});
