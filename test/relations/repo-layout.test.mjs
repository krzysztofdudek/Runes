// RepoLayout.filesNamed: every file of the project with a last name, for a rule that says "exactly one" and so may overlook none.
import { describe, it, expect, beforeEach, afterEach } from '../helpers/expect.mjs';
import path from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { listedFileView } from '@chrisdudek/runes/relations';
import { diskFileView } from '../../dist/relations/file-view.mjs';
import { makeRepoLayout } from '../../dist/relations/repo-layout.mjs';

const DEEP = `${Array.from({ length: 15 }, (_, i) => `d${i}`).join('/')}/x.sh`;
const FILES = ['x.sh', DEEP, 'vendor/x.sh', '.github/x.sh', 'lib/x.sh', 'lib/y.sh', 'out/x.sh', 'skip/x.sh', '.git/x.sh', 'node_modules/p/x.sh', 'a/node_modules/x.sh', 'link/x.sh'];
const excluded = (p) => p === 'out' || p === 'skip/x.sh' || p === 'gone/x.sh';
const FOUND = ['.github/x.sh', DEEP, 'lib/x.sh', 'link/x.sh', 'vendor/x.sh', 'x.sh'];

/** `source` with every call of `list` and `read` counted. */
function counted(source) {
  const calls = { list: 0, read: 0 };
  return { calls, source: { ...source, list: (dir) => (calls.list++, source.list(dir)), read: (p) => (calls.read++, source.read(p)) } };
}
const layoutOf = (source, isExcluded = excluded) => makeRepoLayout('/nowhere', source, isExcluded);

describe('filesNamed', () => {
  let root;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'runes-files-named-'));
    // `link/x.sh` is a symbolic link to a file; `dirlink` and `dead/x.sh` lead to no file.
    for (const file of FILES.filter((f) => f !== 'link/x.sh')) {
      mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(root, file), '');
    }
    mkdirSync(path.join(root, 'link'));
    mkdirSync(path.join(root, 'dead'));
    mkdirSync(path.join(root, 'gone'));
    symlinkSync('../lib/x.sh', path.join(root, 'link/x.sh'));
    symlinkSync('../lib/x.sh', path.join(root, 'gone/x.sh'));
    symlinkSync('nothing', path.join(root, 'dead/x.sh'));
    symlinkSync('lib', path.join(root, 'dirlink'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('gives the same sorted files on a disk and in a listed view, a symbolic link included', () => {
    expect(layoutOf(diskFileView(root, false)).filesNamed('x.sh')).toEqual(FOUND);
    expect(layoutOf(listedFileView(FILES, () => undefined)).filesNamed('x.sh')).toEqual(FOUND);
  });

  it('answers with no file for a name nobody has, and for the name of a folder', () => {
    const layout = layoutOf(listedFileView(FILES, () => undefined));
    for (const name of ['z.sh', 'lib', 'constructor']) expect(layout.filesNamed(name)).toEqual([]);
  });

  it('lists nothing before the first question and nothing after it, and reads no file', () => {
    const { calls, source } = counted(listedFileView(FILES, () => ''));
    const layout = layoutOf(source);
    expect(calls.list).toBe(0);
    layout.filesNamed('x.sh');
    const listed = calls.list;
    expect(listed > 0).toBe(true);
    layout.filesNamed('y.sh');
    layout.filesNamed('z.sh');
    expect(calls.list).toBe(listed);
    expect(calls.read).toBe(0);
  });

  it('lists each folder of 100 000 files once, with no limit of number', () => {
    const many = Array.from({ length: 100_000 }, (_, i) => `p${i % 60_000}/${i < 60_000 ? 'x.sh' : 'y.sh'}`);
    const { calls, source } = counted(listedFileView(many, () => undefined));
    const layout = layoutOf(source);
    expect(layout.filesNamed('x.sh').length).toBe(60_000);
    expect(layout.filesNamed('y.sh').length).toBe(40_000);
    expect(calls.list).toBe(60_001);
  });
});
