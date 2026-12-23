// "Which file a path names" of docs/languages/shell.md, on lists written by hand.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { resolveShellPath, explainShellMiss } from '../../../dist/relations/extractors/shell-resolve.mjs';

const project = (files, { excluded = [], asked = [] } = {}) => ({
  // Both sources of Runes, the disk and a listed view, find a file under a name with a slash at its end too.
  isFile: (p) => files.includes(p.replace(/\/$/, '')),
  isExcluded: (p) => excluded.includes(p),
  filesNamed: (name) => {
    asked.push(name);
    return files.filter((f) => f === name || f.endsWith(`/${name}`)).sort();
  },
});

/** The answer of both functions for one use: the file, or why there is none. */
const answer = (specifier, form, files, { from = 'app/a.sh', ...rest } = {}) => {
  const view = project(files, rest);
  return resolveShellPath(specifier, from, form, view) ?? explainShellMiss(specifier, from, form, view);
};

describe('shell: the table under the steps', () => {
  it('a known start names that very file (step 2)', () => {
    expect(answer('../lib/x.sh', 'script-file', ['lib/x.sh', 'two/lib/x.sh'])).toBe('lib/x.sh');
  });
  it('one file of the project ends in the path (step 3)', () => {
    expect(answer('lib/x.sh', 'script-part', ['lib/x.sh', 'tools/x.sh'])).toBe('lib/x.sh');
  });
  it('the whole name of the folder counts, not its end', () => {
    expect(answer('lib/x.sh', 'script-part', ['mylib/x.sh'])).toBe('unfollowed');
  });
  it('several files end in the path (step 5)', () => {
    expect(answer('lib/x.sh', 'script-part', ['one/lib/x.sh', 'two/lib/x.sh'])).toEqual({ split: ['one/lib/x.sh', 'two/lib/x.sh'] });
  });
  it('a path with a folder does not prefer the file beside the script', () => {
    expect(answer('./lib/x.sh', 'script-process', ['app/lib/x.sh', 'two/lib/x.sh'])).toEqual({ split: ['app/lib/x.sh', 'two/lib/x.sh'] });
  });
  it('a name alone that one file has, beside the script (step 4)', () => {
    expect(answer('common.sh', 'script-process', ['app/common.sh'])).toBe('app/common.sh');
  });
  it('a name alone that several files have, one of them beside the script (step 4)', () => {
    expect(answer('common.sh', 'script-process', ['app/common.sh', 'two/common.sh'])).toBe('app/common.sh');
  });
  it('a name alone after an unknown start', () => {
    const asked = [];
    expect(answer('common.sh', 'script-part', ['app/common.sh'], { asked })).toBe('unfollowed');
    expect(asked).toEqual([]);
  });
  it('a name alone is looked for in the two places and nowhere else', () => {
    expect(answer('./configure', 'script-process', ['third/configure'])).toBe('unfollowed');
  });
});

describe('shell: a name alone', () => {
  it('lies at the root of the repository', () => {
    expect(answer('x.sh', 'script-process', ['x.sh'])).toBe('x.sh');
  });
  it('the two places are one file for a script at the root', () => {
    expect(answer('x.sh', 'script-process', ['x.sh'], { from: 'a.sh' })).toBe('x.sh');
  });
  it('both places hold a file of the name: those two, and no other', () => {
    expect(answer('x.sh', 'script-process', ['app/x.sh', 'x.sh'])).toEqual({ split: ['app/x.sh', 'x.sh'] });
    expect(answer('x.sh', 'script-process', ['app/x.sh', 'two/x.sh', 'x.sh'])).toEqual({ split: ['app/x.sh', 'x.sh'] });
  });
  it('lies at the root beside other files of the name', () => {
    expect(answer('x.sh', 'script-process', ['two/x.sh', 'x.sh'])).toBe('x.sh');
  });
  it('several files have it and none lies in the two places', () => {
    expect(answer('configure', 'script-process', ['one/configure', 'two/configure'])).toEqual({ split: ['one/configure', 'two/configure'] });
  });
  it('x.sh in ten folders and lib/x.sh in one', () => {
    const many = ['app/x.sh', 'lib/x.sh', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `d${n}/x.sh`)];
    expect(answer('x.sh', 'script-process', many)).toBe('app/x.sh');
    expect(answer('x.sh', 'script-process', many, { from: 'other/a.sh' })).toEqual({ split: [...many].sort() });
    expect(answer('lib/x.sh', 'script-process', many)).toBe('lib/x.sh');
  });
  it('is asked of filesNamed by its last name', () => {
    const asked = [];
    answer('./x.sh', 'script-process', ['app/x.sh'], { asked });
    expect(asked).toEqual(['x.sh']);
  });
});

describe('shell: ../ in front', () => {
  it('once and twice before a folder, compared without it', () => {
    expect(answer('../lib/x.sh', 'script-process', ['deep/lib/x.sh'])).toBe('deep/lib/x.sh');
    expect(answer('../../lib/x.sh', 'script-process', ['deep/lib/x.sh'])).toBe('deep/lib/x.sh');
    expect(answer('../../lib/x.sh', 'script-part', ['deep/lib/x.sh'])).toBe('deep/lib/x.sh');
  });
  it('before a name alone, beside the script after the climb', () => {
    expect(answer('../x.sh', 'script-process', ['x.sh'])).toBe('x.sh');
    expect(answer('../../x.sh', 'script-process', ['x.sh'], { from: 'app/b/a.sh' })).toBe('x.sh');
    expect(answer('../x.sh', 'script-process', ['deep/x.sh'])).toBe('unfollowed');
    expect(answer('../x.sh', 'script-process', ['app/x.sh'])).toBe('unfollowed');
  });
  it('takes the file above a script of the same name', () => {
    expect(answer('../x.sh', 'script-process', ['lib/ca/x.sh', 'lib/x.sh'], { from: 'lib/ca/x.sh' })).toBe('lib/x.sh');
  });
});

describe('shell: outside the repository', () => {
  it('a known start that climbs out', () => {
    expect(answer('../../lib/x.sh', 'script-file', ['lib/x.sh'])).toBe('outside');
    expect(answer('../x.sh', 'script-root', ['x.sh'])).toBe('outside');
    expect(answer('..', 'script-root', ['x.sh'])).toBe('outside');
  });
  it('a path from / or ~, whatever its form', () => {
    expect(answer('/lib/x.sh', 'script-process', ['lib/x.sh'])).toBe('outside');
    expect(answer('~/x', 'script-process', ['app/~/x'])).toBe('outside');
    expect(answer('~/lib/*.sh', 'computed', [])).toBe('outside');
  });
  it('a tilde behind ./ is the name of a folder', () => {
    expect(answer('./~/x.sh', 'script-process', ['app/~/x.sh'])).toBe('app/~/x.sh');
  });
});

describe('shell: a start that is known', () => {
  it('counts from the folder of the script or from the root', () => {
    expect(answer('x.sh', 'script-file', ['app/x.sh', 'x.sh'])).toBe('app/x.sh');
    expect(answer('lib/x.sh', 'script-root', ['app/lib/x.sh', 'lib/x.sh'])).toBe('lib/x.sh');
  });
  it('names the script itself too', () => {
    expect(answer('a.sh', 'script-file', ['app/a.sh'])).toBe('app/a.sh');
  });
  it('of a script whose path is written with backslashes', () => {
    expect(answer('../lib/x.sh', 'script-file', ['lib/x.sh'], { from: 'app\\a.sh' })).toBe('lib/x.sh');
  });
  it('goes no further when the file is not there, and asks for no list', () => {
    const asked = [];
    expect(answer('config.sh', 'script-file', ['other/config.sh'], { asked })).toBe('unfollowed');
    expect(asked).toEqual([]);
  });
});

describe('shell: the script itself', () => {
  it('in step 3', () => {
    expect(answer('p/build.sh', 'script-part', ['projects/p/build.sh'], { from: 'projects/p/build.sh' })).toBe('unfollowed');
  });
  it('in step 4', () => {
    expect(answer('build.sh', 'script-process', ['app/build.sh'], { from: 'app/build.sh' })).toBe('unfollowed');
  });
  it('in one of the two places, with another file in the other', () => {
    expect(answer('build.sh', 'script-process', ['app/build.sh', 'build.sh'], { from: 'app/build.sh' })).toEqual({ split: ['app/build.sh', 'build.sh'] });
  });
  it('among several files it is listed with them', () => {
    expect(answer('p/build.sh', 'script-part', ['a/p/build.sh', 'b/p/build.sh'], { from: 'a/p/build.sh' })).toEqual({ split: ['a/p/build.sh', 'b/p/build.sh'] });
  });
});

describe('shell: which files count', () => {
  it('an excluded twin does not make a path ambiguous', () => {
    expect(answer('lib/x.sh', 'script-part', ['lib/x.sh', 'gen/lib/x.sh'], { excluded: ['gen/lib/x.sh'] })).toBe('lib/x.sh');
    expect(answer('x.sh', 'script-process', ['app/x.sh', 'gen/x.sh'], { excluded: ['gen/x.sh'] })).toBe('app/x.sh');
    expect(answer('x.sh', 'script-process', ['app/x.sh', 'x.sh'], { excluded: ['app/x.sh'] })).toBe('x.sh');
    expect(answer('x.sh', 'script-process', ['app/x.sh', 'x.sh'], { excluded: ['x.sh'] })).toBe('app/x.sh');
  });
  it('an excluded file is no target of a known start', () => {
    expect(answer('x.sh', 'script-file', ['app/x.sh'], { excluded: ['app/x.sh'] })).toBe('unfollowed');
  });
  it('nothing under node_modules or .git counts', () => {
    expect(answer('../node_modules/p/x.sh', 'script-file', ['node_modules/p/x.sh'])).toBe('unfollowed');
    expect(answer('p/x.sh', 'script-part', ['lib/p/x.sh', 'node_modules/p/x.sh'])).toBe('lib/p/x.sh');
    expect(answer('.git/hooks/x.sh', 'script-root', ['.git/hooks/x.sh'])).toBe('unfollowed');
  });
});

describe('shell: a path nobody can follow', () => {
  it('computed, and a use without a form', () => {
    expect(answer('$f', 'computed', ['app/$f'])).toBe('unfollowed');
    expect(answer('lib/*.sh', 'computed', ['lib/*.sh'])).toBe('unfollowed');
    expect(answer('lib/x.sh', undefined, ['lib/x.sh'])).toBe('unfollowed');
    expect(answer('/lib/x.sh', undefined, [])).toBe('unfollowed');
  });
  it('a folder is never a target', () => {
    for (const specifier of ['', '.', '..', 'lib/', 'lib']) expect(answer(specifier, 'script-process', ['app/lib/x.sh'])).toBe('unfollowed');
    expect(answer('lib/x.sh/', 'script-process', ['app/lib/x.sh'])).toBe('unfollowed');
    expect(answer('x.sh/', 'script-file', ['app/x.sh'])).toBe('unfollowed');
    expect(answer('app/x.sh/', 'script-root', ['app/x.sh'])).toBe('unfollowed');
    expect(answer('', 'script-file', ['app/x.sh'])).toBe('unfollowed');
  });
  it('a path without a last name asks for no list', () => {
    const asked = [];
    for (const specifier of ['', '.', '..', '../..', 'lib/']) answer(specifier, 'script-process', ['app/lib/x.sh'], { asked });
    expect(asked).toEqual([]);
  });
  it('a path that has a file is no miss with a reason of its own', () => {
    expect(explainShellMiss('x.sh', 'app/a.sh', 'script-file', project(['app/x.sh']))).toBe('unfollowed');
  });
});
