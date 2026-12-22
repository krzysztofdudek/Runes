import { joinRel, type FileSource } from '../file-view.mjs';
import { joinUnder, matchSubpathKey, normalizeExports, splitPackageSpecifier, type TsResolveDeps } from './typescript-resolve.mjs';

/** The stylesheet found, or why there is none (`split`: the files it could be, sorted). */
export type StyleFound = { file: string } | { miss: 'unfollowed' | { split: string[] } };

/** What CSS and Sass ask of a package differently. */
export interface StylePackageAsk {
  /** The conditions of `exports` and `imports` that hold. */
  conditions: readonly string[];
  /** The keys of `exports` that a written path (`.`, `./a`) stands for, in groups: the first group that names a file decides, and two files in one group are a `split`. */
  spellings(subpath: string): ReadonlyArray<readonly string[]>;
  /** The fields of `package.json` that name the stylesheet of the package, in order. One that names a file without one of `endings`, as `main` names a script, is passed over. */
  fields: readonly string[];
  endings: readonly string[];
  /** A field that only some tools read, and before all others: when it names another file than the one found, both are a `split`; when nothing else is found, `unfollowed`. */
  disputedField?: string;
  /** What is looked up in the folder of the package when no field names a stylesheet. Absent: nothing is. */
  index?: string;
  /** What stands at a repository path in the folder of a package that has no `exports`, by the asker's own order of looking. undefined: nothing. */
  lookup(place: string): StyleFound | undefined;
}

const UNFOLLOWED: StyleFound = { miss: 'unfollowed' };

/** The target a value of `exports` or `imports` names: the first string that the conditions reach, in the order of the file. A `null` reached ends it. */
export function pickStyleTarget(value: unknown, conditions: readonly string[]): string | undefined {
  const open: unknown[] = [value];
  while (open.length > 0) {
    const next = open.pop();
    if (typeof next === 'string') return next;
    if (next === null) return undefined;
    if (typeof next !== 'object') continue;
    const branches = Array.isArray(next) ? next : Object.entries(next).flatMap(([key, branch]) => (conditions.includes(key) ? [branch] : []));
    for (let i = branches.length - 1; i >= 0; i--) open.push(branches[i]);
  }
  return undefined;
}

/** `rel` under the folder of a package, or undefined when it leaves that folder. */
function inPackage(dir: string, rel: string): string | undefined {
  const joined = joinUnder(dir, rel);
  return joined === undefined || (dir !== '' && joined !== dir && !joined.startsWith(`${dir}/`)) ? undefined : joined;
}

function exported(exports: unknown, dir: string, subpath: string, ask: StylePackageAsk, files: FileSource): StyleFound {
  const map = normalizeExports(exports);
  for (const group of ask.spellings(subpath)) {
    const found = new Set<string>();
    for (const key of group) {
      const match = matchSubpathKey(map, key);
      let target = match === undefined ? undefined : pickStyleTarget(match.value, ask.conditions);
      if (match?.captured !== undefined) target = target?.split('*').join(match.captured);
      if (target === undefined || !target.startsWith('./') || target.split('/').includes('..') || !ask.endings.some((ending) => target.endsWith(ending))) continue;
      const file = inPackage(dir, target);
      if (file !== undefined && files.isFile(file)) found.add(file);
    }
    if (found.size > 1) return { miss: { split: [...found].sort() } };
    for (const file of found) return { file };
  }
  return UNFOLLOWED;
}

/** The stylesheet of a package without `exports`, asked for by its name alone. */
function entry(manifest: Record<string, unknown>, dir: string, ask: StylePackageAsk, files: FileSource): StyleFound {
  const named = (field: string): string | undefined => {
    const value = manifest[field];
    return typeof value === 'string' && ask.endings.some((ending) => value.endsWith(ending)) ? value : undefined;
  };
  let found: StyleFound | undefined;
  for (const field of ask.fields) {
    const value = named(field);
    if (value === undefined) continue;
    const file = inPackage(dir, value);
    // A field that names a file which is not there, as build output, is what a tool takes: no later field stands in for it.
    found = file !== undefined && files.isFile(file) ? { file } : UNFOLLOWED;
    break;
  }
  if (found === undefined && ask.index !== undefined) found = ask.lookup(joinRel(dir, ask.index));
  const disputed = ask.disputedField === undefined ? undefined : manifest[ask.disputedField];
  if (typeof disputed !== 'string') return found ?? UNFOLLOWED;
  if (found === undefined || !('file' in found)) return UNFOLLOWED;
  const other = inPackage(dir, disputed);
  if (other === found.file) return found;
  return other !== undefined && files.isFile(other) ? { miss: { split: [found.file, other].sort() } } : UNFOLLOWED;
}

/** The stylesheet a package of the repository gives for a specifier with no `~` or `pkg:` before it. undefined: the name is no package of the repository. */
export function resolveStylePackage(specifier: string, fromFile: string, ask: StylePackageAsk, files: FileSource, packages: TsResolveDeps): StyleFound | undefined {
  const split = splitPackageSpecifier(specifier);
  if (split === undefined) return undefined;
  const [name, subpath] = split;
  const pkg = packages.packageNamed(name, fromFile);
  if (pkg === undefined) return undefined;
  // Two packages of the repository share the name.
  if (pkg === 'ambiguous') return UNFOLLOWED;
  const { dir } = pkg;
  const manifest = pkg.manifest as Record<string, unknown>;
  if (manifest.exports !== undefined && manifest.exports !== null) return exported(manifest.exports, dir, subpath, ask, files);
  if (subpath === '.') return entry(manifest, dir, ask, files);
  const place = inPackage(dir, subpath);
  return (place === undefined ? undefined : ask.lookup(place)) ?? UNFOLLOWED;
}
