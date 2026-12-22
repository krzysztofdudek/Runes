import { loadedModules } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  return (await loadedModules(file))
    .filter(({ name }) => name === 'web-tree-sitter' || name.startsWith('web-tree-sitter/'))
    .map(({ line }) => ({ line, message: 'takes a type of web-tree-sitter; let the reader hand over the text it found' }));
}
