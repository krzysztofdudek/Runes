// The uses of one script as short lines: `<line> <form> <specifier>`, the candidates of one use joined by ` | `.
import { extractorForLanguage } from '@chrisdudek/runes/relations';
import { parsedFile, withParsedFile } from './tree-sitter.mjs';

export async function shellUses(code, file = 'app/a.sh', language = file.endsWith('.zsh') ? 'zsh' : 'bash') {
  return withParsedFile(file, code, (tree) => extractorForLanguage(language).uses(parsedFile(file, code, tree, language)).map((use) => `${use.line} ${use.candidates.map((c) => `${c.callForm} ${c.specifier}`).join(' | ')}`), language);
}
