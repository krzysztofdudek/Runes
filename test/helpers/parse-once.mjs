// Parses the text of standard input as the language of the first argument and says so: a child process, because a scanner that never ends holds the thread and only a kill ends it.
import { readFileSync } from 'node:fs';
import { primaryExtensionForLanguage } from '@chrisdudek/runes/grammars';
import { withParsedFile } from './tree-sitter.mjs';

const language = process.argv[2];
await withParsedFile(`x${primaryExtensionForLanguage(language)}`, readFileSync(0, 'utf8'), (tree) => process.stdout.write(`ended ${tree.rootNode.endIndex}`), language);
