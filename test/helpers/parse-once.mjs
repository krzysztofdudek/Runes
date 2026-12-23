// Parses the text of standard input as the language of the first argument, reads its declarations and uses, and says so: a child process, because work that never ends holds the thread and only a kill ends it.
import { readFileSync } from 'node:fs';
import { primaryExtensionForLanguage } from '@chrisdudek/runes/grammars';
import { extractorForLanguage } from '@chrisdudek/runes/relations';
import { parsedFile, withParsedFile } from './tree-sitter.mjs';

const language = process.argv[2];
const text = readFileSync(0, 'utf8');
const name = `x${primaryExtensionForLanguage(language)}`;
await withParsedFile(name, text, (tree) => {
  const file = parsedFile(name, text, tree, language);
  const extractor = extractorForLanguage(language);
  extractor.declarations(file);
  extractor.uses(file);
  process.stdout.write(`ended ${tree.rootNode.endIndex}`);
}, language);
