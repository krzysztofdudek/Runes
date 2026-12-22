import { isBuiltin } from 'node:module';
import { loadedModules } from './lib/tree.mjs';

const allowed = ({ name, typeOnly }) => /^\.\.?\//.test(name) || isBuiltin(name) || (typeOnly && name === 'web-tree-sitter');

export async function check({ files: [file] }) {
  return (await loadedModules(file))
    .filter((loaded) => !allowed(loaded))
    .map(({ name, line }) => ({
      line,
      message: name === 'web-tree-sitter'
        ? 'loads web-tree-sitter as a value; write `import type`, and take the runtime from the consumer'
        : `loads the package ${name}; a file that ships takes only Node\'s own modules and files of src/`,
    }));
}
