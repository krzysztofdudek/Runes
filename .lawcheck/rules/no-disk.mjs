import { globalsNamed, loadedAmong } from './lib/tree.mjs';

/** `createRequire` is here because its `resolve` looks for packages on the disk. */
export async function check({ files: [file] }) {
  return [
    ...await loadedAmong(file, ['fs']),
    ...await globalsNamed(file, ['createRequire']),
  ].map(({ name, line }) => ({ line, message: `reaches the disk with ${name}; take a FileSource of file-view.mts and read through it, and write \`import type\` for a type alone` }));
}
