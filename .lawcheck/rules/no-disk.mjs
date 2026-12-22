import { loadedAmong } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  return (await loadedAmong(file, ['fs']))
    .map(({ name, line }) => ({ line, message: `loads ${name}; take a FileSource of file-view.mts and read through it` }));
}
