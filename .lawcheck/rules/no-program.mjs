import { loadedAmong } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  return (await loadedAmong(file, ['child_process', 'cluster']))
    .map(({ name, line }) => ({ line, message: `loads ${name}; only src/grammars/build.mts, src/mcp/, src/testkit/ and src/fs/ start a program, so let the caller hand in what it would answer` }));
}
