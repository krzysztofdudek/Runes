// What the elements of every page of a repository load, as a browser of the standard reads them: parse5 parses the page, Node's URL resolves each address, and the files of the repository that are named must be, page by page, the files Runes gives edges to from the elements of the page. It shares no code with Runes. What only a server, a template tool or Vite can say is left out, each kind by its name, and counted.
import path from 'node:path';

const PAGE = /\.html?$/i;
// A site deeper than any `..` climbs, so that an address that leaves the repository shows as one.
const SITE = `http://site.invalid/${'_/'.repeat(64)}`;
const SITE_PATH = new URL(SITE).pathname;

const JAVASCRIPT = new Set(['module', ...['application/ecmascript', 'application/javascript', 'application/x-ecmascript', 'application/x-javascript', 'text/ecmascript', 'text/javascript', 'text/x-ecmascript', 'text/x-javascript', 'text/javascript1.0', 'text/javascript1.1', 'text/javascript1.2', 'text/javascript1.3', 'text/javascript1.4', 'text/javascript1.5', 'text/jscript', 'text/livescript']]);
const LINK_LOADS = new Set(['stylesheet', 'icon', 'apple-touch-icon', 'apple-touch-icon-precomposed', 'apple-touch-startup-image', 'mask-icon', 'manifest', 'modulepreload', 'preload', 'prefetch']);
const META = /^(?:og:(?:image|video|audio)(?::url|:secure_url)?|twitter:image|msapplication-(?:tileimage|config|(?:square70x70|square150x150|wide310x150|square310x310)logo))$/;
const VITE_CONFIGS = ['js', 'mjs', 'ts', 'cjs', 'mts', 'cts'].map((e) => `vite.config.${e}`);

const SIGN = /\{\{|\{%|<%|<\?|\$\{|@\{|#\{|~\{|\[\[|%[A-Z_]{3,}%|^@/;
/** The braces and comments of template tools, in which an element is the tool's to write. */
const TEMPLATE = /\{#[\s\S]*?#\}|\{%\s*comment\b[\s\S]*?\bendcomment\s*%\}|\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|<%[\s\S]*?%>|<\?[\s\S]*?\?>/g;

const trim = (value) => value.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '');
const attribute = (node, name, prefix) => node.attrs.find((a) => a.name === name && a.prefix === prefix)?.value;
const word = (node, name) => trim(attribute(node, name) ?? '').toLowerCase();

function candidates(srcset) {
  const out = [];
  const next = /[\t\n\f\r ,]*([^\t\n\f\r ]+)/y;
  const descriptors = /(?:\([^)]*\)?|[^,(])*,?/y;
  for (let m = next.exec(srcset); m !== null; m = next.exec(srcset)) {
    const address = m[1].replace(/,+$/, '');
    out.push(address);
    if (address.length === m[1].length) {
      descriptors.lastIndex = next.lastIndex;
      descriptors.exec(srcset);
      next.lastIndex = descriptors.lastIndex;
    }
  }
  return out;
}

function scriptRuns(node) {
  const type = attribute(node, 'type');
  if (type !== undefined) return type === '' || (trim(type).toLowerCase() === 'module' ? type.toLowerCase() === 'module' : JAVASCRIPT.has(trim(type).toLowerCase()));
  const language = attribute(node, 'language');
  return language === undefined || language === '' || JAVASCRIPT.has(`text/${language.toLowerCase()}`);
}

/** The attributes of one element that make a browser load a file: each as its name, its prefix, its values and whether it is a set of candidates. */
function loading(node, inPicture) {
  const one = (name, prefix) => {
    const value = attribute(node, name, prefix);
    return value === undefined ? [] : [{ name: prefix === undefined ? name : `${prefix}:${name}`, value }];
  };
  const set = (name) => one(name).map((a) => ({ ...a, set: true }));
  if (node.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
    if (node.namespaceURI !== 'http://www.w3.org/2000/svg' || !['use', 'image', 'feImage'].includes(node.tagName)) return [];
    return attribute(node, 'href') !== undefined ? one('href') : one('href', 'xlink');
  }
  switch (node.tagName) {
    case 'img': return [...one('src'), ...set('srcset')];
    case 'script': return scriptRuns(node) ? one('src').map((a) => ({ ...a, module: word(node, 'type') === 'module' })) : [];
    case 'source': return [...(inPicture ? [] : one('src')), ...set('srcset')];
    case 'video': return [...one('src'), ...one('poster')];
    case 'audio': case 'track': case 'embed': case 'frame': return one('src');
    case 'iframe': return attribute(node, 'srcdoc') === undefined ? one('src') : [];
    case 'object': return one('data');
    case 'input': return word(node, 'type') === 'image' ? one('src') : [];
    case 'link': {
      const rel = word(node, 'rel').split(/[\t\n\f\r ]+/);
      const type = word(node, 'type').split(';')[0].trim();
      const loads = rel.some((r) => LINK_LOADS.has(r) && (r !== 'stylesheet' || type === '' || type === 'text/css'));
      return [...(loads ? one('href') : []), ...(rel.includes('preload') ? set('imagesrcset') : [])];
    }
    case 'meta': {
      const named = META.test(word(node, 'property')) || META.test(word(node, 'name'));
      return named && !(word(node, 'name') === 'msapplication-config' && word(node, 'content') === 'none') ? one('content') : [];
    }
    default: return [];
  }
}

/** The elements of one parse in document order, those of a `<template>` too, each with whether a `<picture>` is around it and whether it works as the page stands. */
function elementsOf(document) {
  const out = [];
  const stack = [{ node: document, picture: false, inert: false }];
  while (stack.length > 0) {
    const { node, picture, inert } = stack.pop();
    if (node.tagName !== undefined) out.push({ node, picture, inert });
    const holds = { picture: picture || node.tagName === 'picture', inert: inert || node.tagName === 'template' || node.tagName === 'noscript' };
    const children = (node.content ?? node).childNodes ?? [];
    for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], ...holds });
  }
  return out;
}

const decoded = (name) => name.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
  try {
    return decodeURIComponent(run);
  } catch {
    return run;
  }
});

/** The file of the repository an address names from a URL, '' for what names none, null for an address no URL reads. */
function fileAt(address, base) {
  let url;
  try {
    url = new URL(address, base);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' || url.host !== 'site.invalid' || !url.pathname.startsWith(SITE_PATH)) return '';
  const rest = url.pathname.slice(SITE_PATH.length);
  return /%(?:2f|5c|00)/i.test(rest) ? '' : decoded(rest);
}

export async function pageOracle(result, findings) {
  const pages = result.tracked.filter((f) => f.mode !== '120000' && PAGE.test(f.path)).map((f) => f.path);
  if (pages.length === 0) return { checked: 0 };
  let parse5;
  try {
    parse5 = await import('parse5');
  } catch (err) {
    return { skipped: `the parse5 package is not installed (${err.message})` };
  }
  const listed = new Set(result.tracked.map((f) => f.path));
  const vite = new Map();
  const inVite = (dir) => {
    if (!vite.has(dir)) {
      const at = (name) => (dir === '' ? name : `${dir}/${name}`);
      let manifest = {};
      try {
        if (listed.has(at('package.json'))) manifest = JSON.parse(result.read(at('package.json')).replace(/^\uFEFF/, '')) ?? {};
      } catch {
        manifest = {};
      }
      const own = VITE_CONFIGS.some((name) => listed.has(at(name))) || ['dependencies', 'devDependencies'].some((k) => Object.hasOwn(manifest[k] ?? {}, 'vite'));
      vite.set(dir, own || (dir !== '' && inVite(dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '')));
    }
    return vite.get(dir);
  };
  const uses = new Map();
  for (const r of result.references) {
    if (r.language !== 'html') continue;
    if (!uses.has(r.from)) uses.set(r.from, []);
    uses.get(r.from).push(r);
  }

  const left = new Map();
  const leaveOut = (kind) => left.set(kind, (left.get(kind) ?? 0) + 1);
  let checked = 0;
  for (const page of pages) {
    const text = result.read(page);
    if (text.slice(0, 8000).includes('\0')) continue;
    if (/<select\b(?:(?!<\/select)[\s\S])*?<base\b/i.test(text)) {
      leaveOut('a page with <base> in <select>');
      continue;
    }
    // With scripting on a browser reads the content of <noscript> as text, and Runes counts what stands there; with it off parse5 reads the elements. Both are asked, and the files are one set.
    const parsed = [true, false].map((scriptingEnabled) => elementsOf(parse5.parse(text, { scriptingEnabled, sourceCodeLocationInfo: true })));
    const braces = [...text.matchAll(TEMPLATE)].map((m) => [m.index, m.index + m[0].length]);
    const dir = path.posix.dirname(page).replace(/^\.$/, '');
    const built = inVite(dir);
    const pageUrl = new URL(page.split('/').map(encodeURIComponent).join('/'), SITE);
    const written = parsed[1].find(({ node, inert }) => !inert && node.tagName === 'base' && attribute(node, 'href') !== undefined);
    let base = pageUrl;
    if (written !== undefined) {
      try {
        base = new URL(attribute(written.node, 'href'), pageUrl);
      } catch {
        base = pageUrl;
      }
    }
    const expected = new Map();
    const unjudged = new Set();
    const seen = new Set();
    for (const { node, picture } of parsed.flat()) {
      const at = node.sourceCodeLocation;
      if (node.tagName === 'script' && word(node, 'type') === 'importmap' && at !== null && at !== undefined && !seen.has(`map ${at.startOffset}`)) {
        seen.add(`map ${at.startOffset}`);
        leaveOut('an import map');
      }
      for (const load of loading(node, picture)) {
        const where = at?.attrs?.[load.name];
        const offset = where?.startOffset ?? at?.startOffset ?? 0;
        if (seen.has(`${offset} ${load.name}`)) continue;
        seen.add(`${offset} ${load.name}`);
        const line = where?.startLine ?? at?.startLine ?? 0;
        const filled = load.set === true && SIGN.test(load.value);
        for (const value of filled ? [load.value] : load.set === true ? candidates(load.value) : [load.value]) {
          const address = trim(value);
          if (address === '') continue;
          const skip = (kind) => {
            unjudged.add(address);
            leaveOut(kind);
          };
          if (SIGN.test(address)) skip('an address with a sign of a template');
          else if (braces.some(([from, to]) => offset > from && offset < to)) skip('an element inside the braces or a comment of a template');
          else if (/^[#?]/.test(address)) continue;
          else {
            const file = fileAt(address, base);
            const beside = base === pageUrl ? file : fileAt(address, pageUrl);
            if (built && /^[\\/](?![\\/])/.test(address)) skip('Vite: an address from the start of the site');
            else if (file && beside && file !== beside && listed.has(beside)) skip('an address that <base> and the folder of the page read differently');
            else if (/^[\\/](?![\\/])/.test(address) && base === pageUrl) checked++;
            else if (file && file !== page && listed.has(file)) {
              checked++;
              if (!expected.has(file)) expected.set(file, { line, address });
            } else if (built && load.module === true) skip('Vite: a module script by a name Vite completes');
            else checked++;
          }
        }
      }
    }
    const given = new Set();
    for (const r of uses.get(page) ?? []) {
      if (r.resolved === undefined || r.resolved === page) continue;
      given.add(r.resolved);
      const address = trim(r.candidates[0].specifier);
      if (!expected.has(r.resolved) && !unjudged.has(address)) findings.push({ oracle: 'page', kind: 'extra-file', from: page, line: r.line, subject: r.resolved, runes: 'an edge', answer: 'no element loads it' });
    }
    for (const [file, { line, address }] of expected) {
      if (!given.has(file) && !unjudged.has(address)) findings.push({ oracle: 'page', kind: 'missed-file', from: page, line, subject: file, runes: 'no edge', answer: `loaded as ${address}` });
    }
  }
  return { checked, left: [...left].sort(([a], [b]) => (a < b ? -1 : 1)).map(([kind, n]) => `${kind} ${n}`) };
}
