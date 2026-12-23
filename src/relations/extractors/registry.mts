import type { DependencyExtractor } from './types.mjs';
import { typescriptExtractor } from './typescript.mjs';
import { pythonExtractor } from './python.mjs';
import { goExtractor } from './go.mjs';
import { javaExtractor } from './java.mjs';
import { phpExtractor } from './php.mjs';
import { kotlinExtractor } from './kotlin.mjs';
import { rustExtractor } from './rust.mjs';
import { cExtractor } from './c.mjs';
import { cppExtractor } from './cpp.mjs';
import { csharpExtractor } from './csharp.mjs';
import { rubyExtractor } from './ruby.mjs';
import { cssExtractor } from './css.mjs';
import { scssExtractor } from './scss.mjs';
import { lessExtractor } from './less.mjs';
import { htmlExtractor } from './html.mjs';
import { swiftExtractor } from './swift.mjs';
import { shellExtractor } from './shell.mjs';

const EXTRACTORS: DependencyExtractor[] = [
  typescriptExtractor, // TS / TSX / JS (Phase 1)
  pythonExtractor, // Python (Phase 2)
  goExtractor, // Go (Phase 3)
  javaExtractor, // Java (Phase 4)
  phpExtractor, // PHP (Phase 5)
  kotlinExtractor, // Kotlin (Phase 6) — resolves via the shared SymbolTable, not a path mapping
  rustExtractor, // Rust (Phase 7) — resolves via the crate module tree (crate::/super::/self::)
  cExtractor, // C (.c/.h) — resolves via quoted #include path relative to the includer
  cppExtractor, // C++ (.cpp/.hpp/.cc/.cxx/.hh/.hxx) — same quoted-#include resolver as C
  csharpExtractor, // C# (.cs) — namespace-spanning SymbolTable: using-scope + qualified/bare symbol use → FQN
  rubyExtractor, // Ruby (.rb) — require_relative PATH + constant SymbolTable; mostly silent (reopening → ambiguous)
  cssExtractor, // CSS (.css)
  scssExtractor, // SCSS (.scss)
  lessExtractor, // Less (.less)
  htmlExtractor, // HTML (.html/.htm)
  swiftExtractor, // Swift (.swift) — names over the whole repository, resolved as a path
  shellExtractor, // shell scripts (bash, zsh)
];

const byLanguage = new Map<string, DependencyExtractor>();
for (const e of EXTRACTORS) for (const lang of e.languages) byLanguage.set(lang, e);

export function extractorForLanguage(language: string): DependencyExtractor | undefined {
  return byLanguage.get(language);
}
