import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { makeStyleProject } from '../../../dist/relations/extractors/style-project.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';

const project = (files) => {
  const view = listedFileView(files, () => '');
  return makeStyleProject(view, makeTsResolveDeps(view));
};

describe('the folder a relative address is read from', () => {
  const own = (fromFile, language, callForm = 'url') => project([fromFile]).readFromOwnFolder({ fromFile, language, callForm });

  it('is that of a file compiled by itself', () => {
    expect(own('a/_b.css', 'css')).toBe(true);
    expect(own('a/b.scss', 'scss')).toBe(true);
    expect(own('_a/b.scss', 'scss')).toBe(true);
    expect(own('a/_Card.vue', 'scss')).toBe(true);
  });
  it('is not known for a Sass partial', () => {
    for (const form of ['url', 'url-string', 'style-import', 'style-from']) {
      expect(own('a/_b.scss', 'scss', form)).toBe(false);
      expect(own('_b.scss', 'scss', form)).toBe(false);
    }
  });
});
