import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { resolvePageAddress } from '../../../dist/relations/extractors/html-resolve.mjs';

const files = listedFileView(['x.png', 'r/x.png', 'r/app/x.png', 'r/app/a b.png', 'r/app/a#b.png', 'r/app/a?b.png', 'r/app/α.png', 'r/app/%zz.png', 'r/app/100%.png', 'r/app/two.png', 'r/app/b/x.png', 'r/app/a\\b.png', 'r/node_modules/p/p.css'], () => '');
const answer = (specifier, callForm = 'page', fromFile = 'r/app/index.html') => resolvePageAddress({ specifier, fromFile, callForm }, { files, nearestPackageJson: () => undefined, viteName: () => undefined, sourceOf: () => undefined });

const file = (path) => ({ file: path });
const outside = { miss: 'outside' };
const unfollowed = { miss: 'unfollowed' };

const ADDRESSES = [
  ['x.png', file('r/app/x.png')],
  ['./x.png', file('r/app/x.png')],
  ['../x.png', file('r/x.png')],
  ['../../x.png', file('x.png')],
  ['../../../x.png', outside],
  ['%2e%2E/x.png', file('r/x.png')],
  ['.%2e/x.png', file('r/x.png')],
  ['nowhere/../x.png', file('r/app/x.png')],
  ['nowhere//../../x.png', file('r/app/x.png')],
  ['..\\x.png', file('r/x.png')],
  // A line end or a tab inside an address goes away: an address broken over two lines.
  ['tw\r\n\to.png', file('r/app/two.png')],
  ['a%20b.png', file('r/app/a b.png')],
  ['a%23b.png', file('r/app/a#b.png')],
  ['a%3Fb.png?q#f', file('r/app/a?b.png')],
  ['%CE%B1.png', file('r/app/α.png')],
  ['%zz.png', file('r/app/%zz.png')],
  ['100%.png', file('r/app/100%.png')],
  ['%FF.png', unfollowed],
  ['x.png%00', unfollowed],
  ['a#b.png', unfollowed],
  ['X.png', unfollowed],
  ['x', unfollowed],
  ['x.png/', unfollowed],
  ['x.png/.', unfollowed],
  ['x.png/y/..', unfollowed],
  ['.', unfollowed],
  ['?q', unfollowed],
  ['/x.png', unfollowed],
  ['%2Fx.png', unfollowed],
  // `%2F` and `%5C` part no folders: a browser takes `b%2Fc` for one name, and `..` drops all of it.
  ['b%2Fx.png', unfollowed],
  ['b%2fc/../x.png', unfollowed],
  ['..%2Fx.png', unfollowed],
  ['a%5Cb.png', unfollowed],
  ['b%5C..%5Cx.png', unfollowed],
  ['%2e%2e%2fx.png', unfollowed],
  // The URL standard takes every control character off the ends, HTML only its white space.
  ['\u0001 x.png\u000b\u001f', file('r/app/x.png')],
  ['\u0001https://a.b/x.png', outside],
  ['\u00a0x.png', unfollowed],
  ['b//x.png', file('r/app/b/x.png')],
  ['b//../x.png', file('r/app/b/x.png')],
  ['https://a.b/x.png', outside],
  ['HTTP:x.png', outside],
  ['C:\\x.png', outside],
  ['//a.b/x.png', outside],
  ['\\\\a.b\\x.png', outside],
  ['htt\nps://a.b', outside],
  ['../node_modules/p/p.css', file('r/node_modules/p/p.css')],
  ['../node_modules/p/q.css', outside],
  ['../node_modules', unfollowed],
];

describe('HTML: the file an address names', () => {
  for (const [specifier, want] of ADDRESSES) it(JSON.stringify(specifier), () => expect(answer(specifier)).toEqual(want));
  it('a module script is read from the folder of the page too', () => expect(answer('x.png', 'page-module')).toEqual(file('r/app/x.png')));
  it('an address after a base is not followed', () => expect(answer('x.png', 'page-base')).toEqual(unfollowed));
});
