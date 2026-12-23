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

/** The stylesheet endings a `package.json` field of a folder may name, as in CSS. */
const STYLESHEETS = ['.css', '.scss', '.sass', '.less', '.styl', '.pcss', '.postcss', '.sss'];
/** The fields that name the stylesheet of a folder, in order. */
const FIELDS = ['less', 'style', 'main'];
/** A name Less adds no ending to. */
const HAS_ENDING = /\.[a-z]+$/;

const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

/** One address as a tool reads it. */
interface Reading {
  /** The address joined to the folder of the file; undefined: it leads nowhere beside it (it leaves the repository, starts at `/`, or needs an alias). */
  place: string | undefined;
  /** The same with the ending Less gives the name. */
  named: string | undefined;
  /** The name ends in a dot and lower-case letters, or `inline` adds nothing. */
  exact: boolean;
  /** The address ends in `/`, so it names the folder alone. */
  folderOnly: boolean;
}

/** What one step of a tool finds: an answer; `'stop'`, the tool looks no further and finds nothing; undefined, the next step. */
type Step = (reading: Reading, deps: LessResolveDeps) => StyleAnswer | 'stop' | undefined;

const file = (deps: LessResolveDeps, candidate: string): StyleAnswer => (deps.files.isFile(candidate) ? { file: candidate } : undefined);

/** The stylesheet a folder gives through its `package.json`; `index`: webpack then takes the index of the folder. */
function folder(deps: LessResolveDeps, dir: string, index: boolean): StyleAnswer {
  if (!deps.files.isDirectory(dir)) return undefined;
  const manifest = joinRel(dir, 'package.json');
  if (deps.files.isFile(manifest)) {
    let fields: Record<string, unknown> | undefined;
    try {
      fields = JSON.parse((deps.files.read(manifest) ?? '').replace(/^\uFEFF/, '')) as Record<string, unknown>;
    } catch {
      return UNFOLLOWED;
    }
    for (const field of FIELDS) {
      const value = fields?.[field];
      if (typeof value !== 'string' || value === '') continue;
      const target = path.posix.join(dir, value);
      if (STYLESHEETS.some((ending) => value.endsWith(ending))) return file(deps, target) ?? UNFOLLOWED;
      const found = file(deps, `${target}.less`) ?? file(deps, `${target}.css`);
      if (found !== undefined) return found;
      // A `main` that names a script is a file the tools load as Less; which stylesheet that is, Runes cannot say.
      if (field !== 'main' || deps.files.isFile(target)) return UNFOLLOWED;
    }
  }
  return index ? file(deps, joinRel(dir, 'index.less')) ?? file(deps, joinRel(dir, 'index.css')) : undefined;
}

/** The name Less gives the file, beside the sheet. */
const named: Step = ({ named: name }, deps) => (name === undefined ? undefined : file(deps, name));

/** webpack's own look beside the sheet: the name, `.less`, `.css`, then the folder. A file without an ending that `.less` does not stand beside ends it. */
const webpackBeside: Step = ({ place, exact, folderOnly }, deps) => {
  if (place === undefined) return undefined;
  if (!folderOnly) {
    const found = (exact ? file(deps, place) : undefined) ?? file(deps, `${place}.less`);
    if (found !== undefined) return found;
    if (!exact && deps.files.isFile(place)) return 'stop';
    const css = file(deps, `${place}.css`);
    if (css !== undefined) return css;
  }
  return folder(deps, place, true);
};

const viteBeside: Step = ({ place, folderOnly }, deps) => {
  if (place === undefined) return undefined;
  return (folderOnly ? undefined : file(deps, place) ?? file(deps, `${place}.less`) ?? file(deps, `${place}.css`)) ?? folder(deps, place, false);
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
  const at = path.posix.join(path.posix.dirname(fromFile), address);
  if (at === '..' || at.startsWith('../')) return undefined;
  return at === '.' ? '' : at.replace(/\/$/, '');
}

/** What a tool finds for an address already cut of its `?` and `#`. */
function look(tool: LessTool, address: string, query: boolean, inline: boolean, fromFile: string, deps: LessResolveDeps): StyleAnswer {
  // Vite finds an address with `?` or `#` in `paths` alone, and only some of the time.
  if (tool === 'vite' && query) return undefined;
  const tilde = tool === 'webpack' ? address.lastIndexOf('~') : -1;
  const own = tilde === -1 ? address : address.slice(tilde + 1);
  // `~a` alone is a name webpack looks for as a package and as an alias, not beside the sheet.
  if (tilde !== -1 && !/^[./]/.test(own)) return undefined;
  const exact = inline || HAS_ENDING.test(own);
  const reading: Reading = {
    place: joined(own, fromFile),
    named: joined(exact ? own : `${own}.less`, fromFile),
    exact,
    folderOnly: own.endsWith('/'),
  };
  for (const step of STEPS[tool]) {
    const found = step(reading, deps);
    if (found === 'stop') return undefined;
    if (found !== undefined) return found;
  }
  return undefined;
}

/** What is said of an address no tool finds. */
function nothing(address: string, fromFile: string, deps: LessResolveDeps): StyleAnswer {
  const tilde = address.lastIndexOf('~');
  const name = tilde === -1 ? address : address.slice(tilde + 1);
  if (name.startsWith('/')) return OUTSIDE;
  if (tilde !== -1 && !name.startsWith('.')) return deps.packageOf(name, fromFile) === 'repository' ? UNFOLLOWED : OUTSIDE;
  if (tilde === -1 && !name.startsWith('.') && deps.packageOf(name, fromFile) === 'outside') return OUTSIDE;
  const at = path.posix.join(path.posix.dirname(fromFile), name);
  return at === '..' || at.startsWith('../') || /(?:^|\/)node_modules\//.test(at) ? OUTSIDE : UNFOLLOWED;
}

/** What comes before the search: what names no file of the repository, and the name Less looks for. */
function addressOf(specifier: string, fromFile: string, deps: LessResolveDeps): { answer: StyleAnswer } | { address: string; query: boolean } {
  if (specifier.includes('::')) return { answer: UNFOLLOWED };
  if (/^npm:\/\//i.test(specifier)) return { answer: deps.packageOf(specifier.slice(6), fromFile) === 'repository' ? UNFOLLOWED : OUTSIDE };
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(specifier)) return { answer: OUTSIDE };
  if (specifier.includes('*')) return { answer: UNFOLLOWED };
  const read = specifier.replace(/\\/g, '/');
  // A `#` at the start or right behind `~` is part of the name, which only an alias leads anywhere.
  const cut = [...read.matchAll(/[?#]/g)].find((mark) => !(mark[0] === '#' && (mark.index === 0 || read[mark.index - 1] === '~')));
  return { address: cut === undefined ? read : read.slice(0, cut.index), query: cut !== undefined };
}

/** The file a Less import names (`less-import`, `less-inline`), as each of `tools` finds it. */
export function lessImportOf(use: StyleUse, tools: readonly LessTool[], deps: LessResolveDeps): StyleAnswer {
  const before = addressOf(use.specifier, use.fromFile, deps);
  if ('answer' in before) return before.answer;
  const { address, query } = before;
  if (address === '') return UNFOLLOWED;
  const found = agreed(tools.map((tool) => look(tool, address, query, use.callForm === 'less-inline', use.fromFile, deps)));
  return found ?? nothing(address, use.fromFile, deps);
}

/** The file a Less import names (`less-import`, `less-inline`). */
export function resolveLessImport(use: StyleUse, deps: LessResolveDeps): StyleAnswer {
  return lessImportOf(use, ['less', 'webpack', 'vite'], deps);
}
