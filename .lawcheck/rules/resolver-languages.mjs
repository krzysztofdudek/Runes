const FOLDER = 'src/relations/extractors/';

/** What the resolver takes from C#, Ruby and Java today. A name leaves this list and none joins it. */
const TODAY = ['csharp', 'csharp-reach', 'csharp-resolve', 'java-resolve', 'ruby-resolve'];

export async function check({ files: [file] }) {
  const { uses } = await file.uses();
  return (uses ?? [])
    .filter((use) => use.kind === 'file' && use.file.startsWith(FOLDER) && use.type !== 'shared-reading' && !TODAY.includes(use.file.slice(FOLDER.length, -'.mts'.length)))
    .map((use) => ({ line: use.line, message: `takes ${use.file}; a language is known in registry.mts and resolve-path.mts, and answers here through its hints` }));
}
