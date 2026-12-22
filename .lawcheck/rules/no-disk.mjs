import { globalsNamed, loadedAmong, nodes } from './lib/tree.mjs';

/** `createRequire` is here because its `resolve` looks for packages on the disk. */
export async function check({ files: [file] }) {
  const reaches = [
    ...await loadedAmong(file, ['fs']),
    ...await globalsNamed(file, ['createRequire']),
  ].map(({ name, line }) => ({ line, message: `reaches the disk with ${name}; take a FileSource of file-view.mts and read through it, and write \`import type\` for a type alone` }));
  return file.path.startsWith('src/relations/extractors/') ? [...reaches, ...await viewsOfTheDisk(file)] : reaches;
}

async function viewsOfTheDisk(file) {
  const { root } = await file.tree();
  const lines = [...nodes(root)]
    .filter((node) => node.children.length === 0 || node.type === 'string')
    .filter((node) => node.type !== 'comment' && file.text.slice(node.start, node.end).replace(/^['"]|['"]$/g, '') === 'diskFileView')
    .map((node) => node.line);
  return [...new Set(lines)].map((line) => ({ line, message: 'makes a view of the disk with diskFileView; take the FileSource as a required argument, and leave the default to the public function' }));
}
