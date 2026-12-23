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

// An alias whose key is a pattern takes the addresses it could match from the file beside the page, and no others.
describe('HTML: an alias of Vite whose key is a pattern', () => {
  const sources = ['app/index.html', 'app/part/a.js', 'app/part/b.js', 'app/PART/a.js', 'app/ab.js', 'app/a.js', 'app/main.js', 'lib/a.js', 'part/a.js', 'src/main.js', 'app/pa rt/a.js'];
  const ask = (alias, specifier, callForm = 'page', base) => {
    const texts = { 'vite.config.js': `export default { resolve: { alias: ${alias} } };`, 'app/index.html': base === undefined ? '' : `<base href="${base}">` };
    const files = listedFileView(['vite.config.js', ...sources], (file) => texts[file] ?? '');
    return resolvePageAddress({ specifier, fromFile: 'app/index.html', callForm }, { files, nearestPackageJson: () => undefined, viteName: () => undefined, sourceOf: () => undefined });
  };
  const find = (key) => `[{ find: ${key}, replacement: '/lib' }]`;
  const taken = (alias, ...specifiers) => specifiers.forEach((specifier) => {
    for (const form of ['page', 'page-module']) expect([alias, specifier, ask(alias, specifier, form)]).toEqual([alias, specifier, unfollowed]);
  });
  const kept = (alias, specifier, path) => {
    for (const form of ['page', 'page-module']) expect([alias, specifier, ask(alias, specifier, form)]).toEqual([alias, specifier, file(path)]);
  };

  it('takes what begins with its plain start, and leaves the rest', () => {
    for (const key of ['/^part/', '/^part\\//', '/^par\\w+/', '/^part(\\/.*)?$/', '/^pa+rt/', '/^part[/]/']) {
      taken(find(key), 'part/a.js', 'part/b.js?x=1');
      kept(find(key), './part/a.js', 'app/part/a.js');
      kept(find(key), './main.js', 'app/main.js');
      kept(find(key), '/src/main.js', 'src/main.js');
    }
    for (const key of ['/^~/', '/^@\\//']) kept(find(key), 'main.js', 'app/main.js');
    taken(find('/^\\.\\/part/'), './part/a.js');
    kept(find('/^\\.\\/part/'), 'part/a.js', 'app/part/a.js');
    taken(find('/^\\/src/'), '/src/main.js');
    kept(find('/^\\/src/'), './main.js', 'app/main.js');
  });
  it('takes what holds the plain start of a pattern without ^, and leaves the rest', () => {
    for (const key of ['/part/', '/part\\//', '/par\\w+/', '/part(\\/.*)?/', '/pa+rt/', '/part[/]/']) {
      taken(find(key), 'part/a.js', './part/a.js', '/part/a.js', 'part/b.js?x=1');
      kept(find(key), './main.js', 'app/main.js');
      kept(find(key), '/src/main.js', 'src/main.js');
    }
    for (const key of ['/~@x\\/(.*)/', '/~@ibm\\/plex\\/(.*)/']) kept(find(key), './part/a.js', 'app/part/a.js');
    taken(find('/~@x\\/(.*)/'), '~@x/a.js', 'part/~@x/a.js');
    taken(find('/PART/i'), 'part/a.js', 'PART/a.js');
    kept(find('/PART/'), './part/a.js', 'app/part/a.js');
    // The server is asked for the address by a path that holds the word.
    taken(find('/app/'), './main.js');
  });
  it('takes a module address written without its ending too', () => {
    for (const alias of ["{ part: '/lib' }", find('/^part/'), find('/part/')]) {
      expect([alias, ask(alias, 'part/a', 'page-module')]).toEqual([alias, unfollowed]);
      expect([alias, ask(alias, './main', 'page-module')]).toEqual([alias, file('app/main.js')]);
    }
    expect(ask(find('/part/'), './part/a', 'page-module')).toEqual(unfollowed);
  });
  it('drops a last character that may be missing, and reads the flag i', () => {
    for (const key of ['/^ab?/', '/^ab*/', '/^ab{0,2}/']) {
      taken(find(key), 'a.js', 'ab.js');
      kept(find(key), 'main.js', 'app/main.js');
    }
    taken(find('/^part/i'), 'PART/a.js', 'part/a.js');
    kept(find('/^part/'), 'PART/a.js', 'app/PART/a.js');
  });
  it('reads the address as written beside its decoded name', () => {
    taken(find('/^pa%20/'), 'pa%20rt/a.js');
    taken(find('/^pa rt/'), 'pa%20rt/a.js');
  });
  it('takes every address where no plain start can be told', () => {
    const any = ['/part|x/', '/a?b/', '/(part)/', '/part/m', '/^a|b/', '/^(part)/', '/^.art/', '/^\\w+/', '/^p?art/', "new RegExp('^part')", 'key', '/^part/m'].map(find);
    for (const alias of [...any, "{ [key]: '/lib' }", "{ ...shared, part: '/lib' }", 'shared', "[...shared, { find: 'x', replacement: '/lib' }]"]) taken(alias, 'main.js', './main.js', '/src/main.js');
  });
  it('takes what a key that ends in `/` begins', () => {
    taken("{ 'part/': '/lib/' }", 'part/a.js');
    kept("{ 'part/': '/lib/' }", 'main.js', 'app/main.js');
    kept("{ 'part/': '/lib/' }", './part/a.js', 'app/part/a.js');
  });
  it('yields to an earlier key that names the file', () => {
    expect(ask("[{ find: 'part', replacement: '/app/part' }, { find: /^p/, replacement: '/lib' }]", 'part/a.js')).toEqual(file('app/part/a.js'));
  });
  it("takes an address the server is asked for by a path the key begins", () => {
    for (const alias of [find('/^\\/app\\/part/'), "{ '/app/part': '/lib' }"]) {
      taken(alias, 'part/a.js', './part/a.js');
      kept(alias, './main.js', 'app/main.js');
    }
    // A `..` above the root of the project stops there for a browser.
    taken(find('/^\\/part/'), '../part/a.js');
    expect(ask(find('/^\\/app\\/sub/'), 'a.js', 'page-base', 'sub/')).toEqual(unfollowed);
    expect(ask(find('/^\\/app\\/part/'), './main.js', 'page-base', '/app/')).toEqual(file('app/main.js'));
  });
  it('takes an address after a base too, as a plain key does', () => {
    for (const alias of [find('/^part/'), "{ part: '/lib' }"]) {
      expect(ask(alias, 'part/a.js', 'page-base', './')).toEqual(unfollowed);
      expect(ask(alias, './main.js', 'page-base', './')).toEqual(file('app/main.js'));
    }
  });
});
