import path from 'node:path';

/**
 * The file a path of a shell script names, by the steps of "Which file a path names" in docs/languages/shell.md.
 *
 * `specifier` is the path from where it starts and `callForm` says where that is: `'script-file'`, `'script-root'`, `'script-process'`, `'script-part'` or `'computed'`. A use without one of these has no known start and is never followed.
 */
export interface ShellFiles {
  /** Whether the project holds this file under exactly this case. */
  isFile(repoRelPosix: string): boolean;
  /** True when the caller excludes this repo-relative POSIX path. */
  isExcluded?(repoRelPosix: string): boolean;
  /** Every file of the project with this last name, sorted. */
  filesNamed(name: string): readonly string[];
}

type Miss = 'outside' | 'unfollowed' | { split: string[] };

export function resolveShellPath(specifier: string, fromFile: string, callForm: string | undefined, files: ShellFiles): string | undefined {
  const found = search(specifier, fromFile, callForm, files);
  return typeof found === 'object' && 'file' in found ? found.file : undefined;
}

/** Why a path bound no file, asked only after {@link resolveShellPath} answered undefined for the same arguments. `{ split }` holds the files, sorted, that the path fits. */
export function explainShellMiss(specifier: string, fromFile: string, callForm: string | undefined, files: ShellFiles): Miss {
  const found = search(specifier, fromFile, callForm, files);
  return typeof found === 'object' && 'file' in found ? 'unfollowed' : found;
}

function search(specifier: string, fromFile: string, callForm: string | undefined, files: ShellFiles): { file: string } | Miss {
  if (callForm === undefined) return 'unfollowed';
  if (specifier.startsWith('/') || specifier.startsWith('~')) return 'outside';
  const from = fromFile.replace(/\\/g, '/');
  const counts = (file: string): boolean => !/(^|\/)(\.git|node_modules)\//.test(file) && files.isExcluded?.(file) !== true;
  const beside = path.posix.join(path.posix.dirname(from), specifier);

  if (callForm === 'script-file' || callForm === 'script-root') {
    const target = callForm === 'script-file' ? beside : path.posix.normalize(specifier);
    if (climbsOut(target)) return 'outside';
    return !target.endsWith('/') && files.isFile(target) && counts(target) ? { file: target } : 'unfollowed';
  }
  if (callForm !== 'script-process' && callForm !== 'script-part') return 'unfollowed';

  const written = path.posix.normalize(specifier);
  const tail = written.replace(/^(\.\.\/)+/, '');
  const name = tail.slice(tail.lastIndexOf('/') + 1);
  if (name === '' || name === '.' || name === '..') return 'unfollowed';
  const only = (file: string): { file: string } | Miss => (file === from ? 'unfollowed' : { file });

  if (tail !== name) {
    const fits = files.filesNamed(name).filter((file) => counts(file) && (file === tail || file.endsWith(`/${tail}`)));
    if (fits.length === 1) return only(fits[0]!);
    return fits.length > 1 ? { split: fits } : 'unfollowed';
  }

  if (callForm !== 'script-process') return 'unfollowed';
  const named = files.filesNamed(name).filter(counts);
  // Step 4 holds only while the project has one file of the name: with more, the two places are not asked.
  const places = named.length > 1 ? [] : [...new Set([beside, written])].filter((place) => named.includes(place));
  if (places.length === 1) return only(places[0]!);
  if (named.length > 1) return { split: named };
  return 'unfollowed';
}

function climbsOut(normalised: string): boolean {
  return normalised === '..' || normalised.startsWith('../');
}
