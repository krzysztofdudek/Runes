import { isBuiltin } from 'node:module';
import { loadedModules } from './lib/tree.mjs';

const allowed = ({ name, typeOnly }) => (/^\.\.?\//.test(name) && !name.includes('node_modules/')) || isBuiltin(name) || (typeOnly && name === 'web-tree-sitter');

export async function check({ files: [file] }) {
  return (await loadedModules(file))
    .filter((loaded) => !allowed(loaded))
    .map(({ name, line }) => ({
      line,
      message: name === 'web-tree-sitter'
        ? 'loads web-tree-sitter as a value; write `import type`, and take the runtime from the consumer'
        : `loads the package ${name}; a consumer does not have it, so take one of Node\'s own modules or write what you need here`,
    }));
}
