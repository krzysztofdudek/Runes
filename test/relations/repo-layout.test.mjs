// RepoLayout.filesNamed: every file of the project with a last name, for a rule that says "exactly one" and so may overlook none.
import { describe, it, expect, beforeEach, afterEach } from '../helpers/expect.mjs';
import path from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { listedFileView } from '@chrisdudek/runes/relations';
import { diskFileView } from '../../dist/relations/file-view.mjs';
import { makeRepoLayout } from '../../dist/relations/repo-layout.mjs';

const DEEP = `${Array.from({ length: 15 }, (_, i) => `d${i}`).join('/')}/x.sh`;
const FILES = ['x.sh', DEEP, 'vendor/x.sh', '.github/x.sh', 'lib/x.sh', 'lib/y.sh', 'out/x.sh', 'skip/x.sh', '.git/x.sh', 'node_modules/p/x.sh', 'a/node_modules/x.sh', 'link/x.sh'];
const excluded = (p) => p === 'out' || p === 'skip/x.sh' || p === 'gone/x.sh';
const FOUND = ['.github/x.sh', DEEP, 'lib/x.sh', 'link/x.sh', 'vendor/x.sh', 'x.sh'];

/** `source` with every call of `list`, `isFile` and `read` counted. */
function counted(source) {
  const calls = { list: 0, isFile: 0, read: 0 };
  return { calls, source: { ...source, list: (dir) => (calls.list++, source.list(dir)), isFile: (p) => (calls.isFile++, source.isFile(p)), read: (p) => (calls.read++, source.read(p)) } };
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

  it('follows no link to a folder, ends on a link in a circle and takes a link out of the project for a file', () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'runes-files-named-outside-'));
    try {
      writeFileSync(path.join(outside, 'x.sh'), '');
      mkdirSync(path.join(root, 'odd'));
      symlinkSync(path.join(outside, 'x.sh'), path.join(root, 'odd/out.sh'));
      symlinkSync('circle.sh', path.join(root, 'odd/circle.sh'));
      symlinkSync('..', path.join(root, 'odd/up'));
      symlinkSync(outside, path.join(root, 'odd/away'));
      const layout = layoutOf(diskFileView(root, false));
      expect(layout.filesNamed('out.sh')).toEqual(['odd/out.sh']);
      for (const name of ['circle.sh', 'up', 'away']) expect(layout.filesNamed(name)).toEqual([]);
      expect(layout.filesNamed('x.sh')).toEqual(FOUND);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('takes a name in another case for another name, on a disk and in a listed view', () => {
    // A folder of its own: the disks of macOS and Windows hold one of `lib/x.sh` and `lib/X.sh`, not both.
    mkdirSync(path.join(root, 'upper'));
    writeFileSync(path.join(root, 'upper/X.sh'), '');
    for (const source of [diskFileView(root, false), listedFileView([...FILES, 'upper/X.sh'], () => undefined)]) {
      const layout = layoutOf(source);
      expect(layout.filesNamed('X.sh')).toEqual(['upper/X.sh']);
      expect(layout.filesNamed('x.sh')).toEqual(FOUND);
    }
  });

  // A listed view has no such folder: the files of a commit are all listed. Root reads it anyway, and Windows has no such mode.
  it('passes over a folder of the disk that nobody may read', () => {
    if (process.platform === 'win32' || process.getuid() === 0) return;
    mkdirSync(path.join(root, 'locked'));
    writeFileSync(path.join(root, 'locked/x.sh'), '');
    chmodSync(path.join(root, 'locked'), 0);
    try {
      expect(layoutOf(diskFileView(root, false)).filesNamed('x.sh')).toEqual(FOUND);
    } finally {
      chmodSync(path.join(root, 'locked'), 0o755);
    }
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
    // A listing says what a file is; asking again would be one call on the disk for every file of the project.
    expect(calls.isFile).toBe(0);
  });
});
