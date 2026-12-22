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

const mayUse = (from, use) => {
  const own = languageOf(from);
  const other = languageOf(use.file);
  return other === own || use.type === 'shared-reading' || SHARED_SETTINGS.includes(nameOf(use.file))
    || (own === 'scss' && other === 'css') || (ALSO[own] ?? []).includes(nameOf(use.file));
};

export async function check({ files: [file] }) {
  const { uses } = await file.uses();
  return (uses ?? [])
    .filter((use) => use.kind === 'file' && use.file.startsWith(FOLDER) && !mayUse(file.path, use))
    .map((use) => ({ line: use.line, message: `takes ${nameOf(use.file)}.mts of another language; move what both need into a file of its own, <a>-<b>-shared.mts` }));
}
