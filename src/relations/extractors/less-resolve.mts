import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { agreed } from './css-less-shared.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** What the resolvers of Less are given. They reach nothing of TypeScript, CSS or a stylesheet's settings by themselves. */
export interface LessResolveDeps {
  /** The files an address may name, each under its exact case; a file the caller excludes is not among them. */
  files: FileSource;
  /** What the package of a bare address is, `a` of `a/b.less`: `repository`, a package of that name is in the repository; `outside`, a `package.json` above the file declares it and the repository holds none; undefined, neither, or the address is no bare name. */
  packageOf(specifier: string, fromFile: string): 'repository' | 'outside' | undefined;
}

/** The tools whose order of looking Runes knows. Without a configuration all three are asked. */
export type LessTool = 'less' | 'webpack' | 'vite';

/** The endings of a stylesheet: a `main` of a folder that names a file with none of them names a script. */
const STYLESHEETS = ['.css', '.scss', '.sass', '.less', '.styl', '.pcss', '.postcss', '.sss'];
/** The fields that name the stylesheet of a folder, in order. */
const FIELDS = ['less', 'style', 'main'];
/** A place Less adds no ending to. It takes a `;` for the start of a query. */
const HAS_ENDING = /\.[a-z]*$|;/;
/** An address webpack reads as the name of a package alone, so as a folder: `~a`, `~a/`, `~@s/a`, `~a.less`. */
const ALONE = /^~(?:@[^/]+\/)?[^/]+\/?$/;

const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

/** One address as a tool reads it. */
interface Reading {
  /** The name Less gives the file, beside the sheet: the address as written, joined to the folder of the file, with the ending Less adds; undefined: there is none. */
  named: string | undefined;
  /** The address joined to the folder of the file; undefined: it leads nowhere beside it (it leaves the repository, starts at `/`, or needs an alias). */
  place: string | undefined;
  /** `inline` stands beside the address, so Less adds nothing to a name. */
  inline: boolean;
  /** The address names the folder alone, as `a/` does. */
  folderOnly: boolean;
}

/** What one step of a tool finds: an answer; `'stop'`, the tool looks no further and finds nothing; undefined, the next step. */
type Found = StyleAnswer | 'stop';
type Step = (reading: Reading, deps: LessResolveDeps) => Found;

/** An address cut of its `?` and `#`: with `/` for each `\`, as written, and whether anything was cut. */
interface Address {
  address: string;
  written: string;
  query: boolean;
}

const file = (deps: LessResolveDeps, candidate: string): StyleAnswer => (deps.files.isFile(candidate) ? { file: candidate } : undefined);

/** The `package.json` of a folder: its fields, `{}` when there is none, `'stop'` when it cannot be read. */
function manifestOf(deps: LessResolveDeps, dir: string): Record<string, unknown> | 'stop' {
  const manifest = joinRel(dir, 'package.json');
  if (!deps.files.isFile(manifest)) return {};
  try {
    return (JSON.parse((deps.files.read(manifest) ?? '').replace(/^\uFEFF/, '')) as Record<string, unknown> | null) ?? {};
  } catch {
    return 'stop';
  }
}

/** A place joined from a folder and a name, as the files are listed: no `/` at its end, and `''` for the folder of the repository. */
function placeOf(dir: string, name: string): string {
  const at = path.posix.join(dir, name).replace(/\/$/, '');
  return at === '.' ? '' : at;
}

/** What the fields of a `package.json` name: the first field that leads `at` to a file. A field that leads nowhere is passed over, as the tools do. */
function fieldOf(manifest: Record<string, unknown>, dir: string, at: (place: string, folderOnly: boolean, name: string) => Found): Found {
  for (const name of FIELDS) {
    const value = manifest[name];
    if (typeof value !== 'string') continue;
    const found = at(placeOf(dir, value), value.endsWith('/'), name);
    if (found === undefined) continue;
    // The tools load the script a `main` names as if it were Less, and stop at it. No project means that.
    return found !== 'stop' && 'file' in found && name === 'main' && !STYLESHEETS.some((ending) => found.file.endsWith(ending)) ? UNFOLLOWED : found;
  }
  return undefined;
}

/** The name Less gives the file, beside the sheet. */
const named: Step = ({ named: name }, deps) => (name === undefined ? undefined : file(deps, name));

/** The file webpack finds at a place: the name, `.less`, `.css`. A file without an ending that `.less` does not stand beside ends its search, because Less then asks for the one with `.less`. */
function webpackFile(deps: LessResolveDeps, place: string, inline: boolean): Found {
  const exact = inline || HAS_ENDING.test(place);
  const found = (exact ? file(deps, place) : undefined) ?? file(deps, `${place}.less`);
  if (found !== undefined) return found;
  return deps.files.isFile(place) ? 'stop' : file(deps, `${place}.css`);
}

/** What webpack finds at a place: the file, then the folder with its fields and its index. `asked`: the fields already followed, as one may name another folder, and two folders each other: webpack refuses such a round. */
function webpackAt(deps: LessResolveDeps, place: string, folderOnly: boolean, inline: boolean, asked = new Set<string>()): Found {
  const found = folderOnly ? undefined : webpackFile(deps, place, inline);
  if (found !== undefined) return found;
  const manifest = manifestOf(deps, place);
  if (manifest === 'stop') return 'stop';
  const at = (target: string, folder: boolean, name: string): Found => {
    const key = `${place}/${name}`;
    if (target === place) return undefined;
    if (asked.has(key)) return 'stop';
    asked.add(key);
    return webpackAt(deps, target, folder, inline, asked);
  };
  return fieldOf(manifest, place, at) ?? webpackFile(deps, joinRel(place, 'index'), inline);
}

const webpackBeside: Step = ({ place, folderOnly, inline }, deps) => (place === undefined ? undefined : webpackAt(deps, place, folderOnly, inline));

/** The file Vite finds at a place: the name, `.less`, `.css`. */
const viteFile = (deps: LessResolveDeps, place: string): StyleAnswer => file(deps, place) ?? file(deps, `${place}.less`) ?? file(deps, `${place}.css`);

/** Vite's look beside the sheet: the file, then the fields of the folder, never its index. A field names no folder. */
const viteBeside: Step = ({ place, folderOnly }, deps) => {
  if (place === undefined) return undefined;
  const found = folderOnly ? undefined : viteFile(deps, place);
  if (found !== undefined) return found;
  const manifest = manifestOf(deps, place);
  if (manifest === 'stop') return 'stop';
  // After the fields Vite reads `exports`, whose conditions are read where packages are.
  return fieldOf(manifest, place, (target) => viteFile(deps, target)) ?? (manifest['exports'] === undefined ? undefined : UNFOLLOWED);
};

/** Each tool's order. */
const STEPS: Record<LessTool, readonly Step[]> = {
  less: [named],
  webpack: [named, webpackBeside],
  vite: [viteBeside],
};

/** The address joined to the folder of the file, or undefined when it leads nowhere beside it. */
function joined(address: string, fromFile: string): string | undefined {
  if (address.startsWith('/') || address.startsWith('#')) return undefined;
  const at = placeOf(path.posix.dirname(fromFile), address);
  return at === '..' || at.startsWith('../') ? undefined : at;
}

/** The name Less gives an address, beside the file. The ending is that of the place, so `.` in a folder `src` is `src.less`. */
function nameOf(address: string, inline: boolean, fromFile: string): string | undefined {
  const place = address.endsWith('/') ? undefined : joined(address, fromFile);
  if (place === undefined || place === '') return undefined;
  return inline || HAS_ENDING.test(place) ? place : `${place}.less`;
}

/** How a tool reads an address already cut of its `?` and `#`; undefined: it leads the tool nowhere beside the sheet. */
function readingOf(tool: LessTool, { address, written }: Address, inline: boolean, fromFile: string): Reading | undefined {
  const tilde = tool === 'webpack' ? address.lastIndexOf('~') : -1;
  const own = address.slice(tilde + 1);
  // Behind a `~` webpack looks for `.` and `..` as folders alone too.
  const alone = tilde !== -1 && ALONE.test(written);
  // `~a` alone is written for a package, so neither a file nor a folder of that name beside the sheet is asked.
  if (alone && !/^\.\.?\/?$/.test(own)) return undefined;
  const place = joined(own, fromFile);
  return { named: nameOf(address, inline, fromFile), place, inline, folderOnly: alone || own.endsWith('/') || place === '' };
}

/** What a tool finds for an address already cut of its `?` and `#`. */
function look(tool: LessTool, address: Address, inline: boolean, fromFile: string, deps: LessResolveDeps): StyleAnswer {
  // Vite finds an address with `?` or `#` in `paths` alone, and only some of the time.
  if (tool === 'vite' && address.query) return undefined;
  const reading = readingOf(tool, address, inline, fromFile);
  if (reading === undefined) return undefined;
  // With a `\` in the address no tool looks further than for the name Less gives the file.
  for (const step of address.written === address.address ? STEPS[tool] : [named]) {
    const found = step(reading, deps);
    if (found === 'stop') return undefined;
    if (found !== undefined) return found;
  }
  return undefined;
}

/** What is said of an address no tool finds. */
function nothing(address: string, fromFile: string, deps: LessResolveDeps): StyleAnswer {
  const tilde = address.lastIndexOf('~');
  const name = address.slice(tilde + 1);
  if (name.startsWith('/')) return OUTSIDE;
  if (tilde !== -1 && !name.startsWith('.')) return deps.packageOf(name, fromFile) === 'repository' ? UNFOLLOWED : OUTSIDE;
  if (deps.packageOf(name, fromFile) === 'outside') return OUTSIDE;
  const at = path.posix.join(path.posix.dirname(fromFile), name);
  return at === '..' || at.startsWith('../') || /(?:^|\/)node_modules\//.test(at) ? OUTSIDE : UNFOLLOWED;
}

/** What comes before the search: what names no file of the repository, and the name Less looks for. */
function addressOf(specifier: string, fromFile: string, deps: LessResolveDeps): { answer: StyleAnswer } | Address {
  if (specifier.includes('::')) return { answer: UNFOLLOWED };
  if (/^npm:\/\//i.test(specifier)) return { answer: deps.packageOf(specifier.slice(6), fromFile) === 'repository' ? UNFOLLOWED : OUTSIDE };
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(specifier)) return { answer: OUTSIDE };
  if (specifier.includes('*')) return { answer: UNFOLLOWED };
  const read = specifier.replace(/\\/g, '/');
  // A `#` at the start or right behind `~` is part of the name, which only an alias leads anywhere.
  const cut = [...read.matchAll(/[?#]/g)].find((mark) => !(mark[0] === '#' && (mark.index === 0 || read[mark.index - 1] === '~')));
  return { address: read.slice(0, cut?.index), written: specifier.slice(0, cut?.index), query: cut !== undefined };
}

/** The file a Less import names (`less-import`, `less-inline`), as each of `tools` finds it. */
export function lessImportOf(use: StyleUse, tools: readonly LessTool[], deps: LessResolveDeps): StyleAnswer {
  const before = addressOf(use.specifier, use.fromFile, deps);
  if ('answer' in before) return before.answer;
  const { address } = before;
  if (address === '') return UNFOLLOWED;
  const found = agreed(tools.map((tool) => look(tool, before, use.callForm === 'less-inline', use.fromFile, deps)));
  return found ?? nothing(address, use.fromFile, deps);
}

/** The file a Less import names (`less-import`, `less-inline`). */
export function resolveLessImport(use: StyleUse, deps: LessResolveDeps): StyleAnswer {
  return lessImportOf(use, ['less', 'webpack', 'vite'], deps);
}
