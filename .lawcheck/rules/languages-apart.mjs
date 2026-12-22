const FOLDER = 'src/relations/extractors/';
const nameOf = (path) => path.slice(FOLDER.length, -'.mts'.length);
const languageOf = (path) => nameOf(path).split('-')[0];

/** Settings that more than one language may read. What several readers share is the type `shared-reading`. */
const SHARED_SETTINGS = ['bundler-alias', 'semver-range'];

/** What stylesheets take from others, by the first word of the file's name: SCSS builds on CSS, and both ask the TypeScript resolver about packages. */
const ALSO = {
  css: ['style-package', 'style-project', 'typescript-resolve'],
  scss: ['style-package', 'style-project', 'typescript-resolve'],
  style: ['typescript-resolve'],
};

/** The types whose list has `shared-reading`. The others need a type of their own for what two languages share. */
const TAKE_SHARED = ['reader', 'old-reader', 'name-binder', 'style-resolver'];

const mayUse = (from, use) => {
  const own = languageOf(from);
  const other = languageOf(use.file);
  return other === own || use.type === 'shared-reading' || SHARED_SETTINGS.includes(nameOf(use.file))
    || (own === 'scss' && other === 'css') || (ALSO[own] ?? []).includes(nameOf(use.file));
};

export async function check({ files: [file] }) {
  const { uses } = await file.uses();
  const instead = TAKE_SHARED.includes(file.type)
    ? 'move what both need into a file of its own, <a>-<b>-shared.mts'
    : 'what both need is a file of a new type; ask for it, it starts in docs/architecture.md';
  return (uses ?? [])
    .filter((use) => use.kind === 'file' && use.file.startsWith(FOLDER) && !mayUse(file.path, use))
    .map((use) => ({ line: use.line, message: `takes ${nameOf(use.file)}.mts of another language; ${instead}` }));
}
