import type { Node } from 'web-tree-sitter';
import { single, type DependencyExtractor, type DetectedDep, type ParsedFile, type PathCallForm } from './types.mjs';
import { lineReader } from './lines.mjs';
import { htmlAddress, srcsetAddresses, type HtmlAddress } from './html-address.mjs';
import { isTemplateAddress, templateTagUses } from './html-templates.mjs';

/** The nodes that hold the name and the attributes of an element. */
const TAGS = new Set(['start_tag', 'self_closing_tag', 'void_element']);

/** The script types a browser runs (the JavaScript MIME type essences of the MIME Sniffing Standard, and `module`). */
const RUNS = new Set(['module', ...['application', 'text'].flatMap((type) => ['ecmascript', 'javascript', 'x-ecmascript', 'x-javascript'].map((sub) => `${type}/${sub}`)), ...['javascript1.0', 'javascript1.1', 'javascript1.2', 'javascript1.3', 'javascript1.4', 'javascript1.5', 'jscript', 'livescript'].map((sub) => `text/${sub}`)]);

/** An address that names no file of its own. */
const NO_FILE = /^(?:data|blob|about|javascript):/i;

type Attributes = ReadonlyMap<string, Node>;

/** Where an element stands: what it loads differs inside `svg` and `picture`. */
interface Context {
  svg: boolean;
  picture: boolean;
}

/** The words of `rel` that make a browser load the `href` of a link. A stylesheet is asked for its `type` besides. */
const LOADS = new Set(['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed', 'apple-touch-startup-image', 'mask-icon', 'manifest', 'modulepreload', 'preload', 'prefetch']);

/** The `property` or `name` of a `meta` whose `content` names a file of the page. */
const META = /^(?:(?:og:(?:image|video|audio))(?::url|:secure_url)?|twitter:image|msapplication-(?:tileimage|config|(?:square70x70|square150x150|wide310x150|square310x310)logo))$/;

/** The elements inside `svg` whose content is HTML again. */
const BACK_TO_HTML = new Set(['foreignobject', 'desc', 'title']);

const SPACE_AT_AN_END = /^["']?[\t\n\f\r ]|[\t\n\f\r ]["']?$/;

/** The value of an attribute in lower case, white space at its ends taken off. */
const word = (attributes: Attributes, name: string): string => {
  const attribute = attributes.get(name);
  return attribute === undefined ? '' : (htmlAddress(attribute)?.specifier.toLowerCase() ?? '');
};

/** The text of a written value, quotes and all; undefined when the attribute has none. */
const written = (attributes: Attributes, name: string): string | undefined => attributes.get(name)?.namedChildren[1]?.text;

/** A keyword a browser compares without taking white space off. */
const keyword = (attributes: Attributes, name: string): string => (SPACE_AT_AN_END.test(written(attributes, name) ?? '') ? '' : word(attributes, name));

/** Whether a script of the page runs, and as what. Only a missing or empty `type` counts as none, and `language` is taken as written. */
function scriptType(attributes: Attributes): string {
  const empty = (name: string): boolean => ['', '""', "''"].includes(written(attributes, name) ?? '');
  if (attributes.has('type')) return empty('type') ? 'text/javascript' : word(attributes, 'type');
  return empty('language') ? 'text/javascript' : `text/${keyword(attributes, 'language')}`;
}

/** The addresses an element loads, and the form each is read in. */
function loads(element: string, attributes: Attributes, context: Context): { addresses: HtmlAddress[]; callForm: PathCallForm } {
  const at = (name: string): HtmlAddress[] => {
    const attribute = attributes.get(name);
    const address = attribute === undefined ? undefined : htmlAddress(attribute);
    return address === undefined ? [] : [address];
  };
  const all = (name: string): HtmlAddress[] => {
    const attribute = attributes.get(name);
    return attribute === undefined ? [] : srcsetAddresses(attribute);
  };
  const page = (addresses: HtmlAddress[]) => ({ addresses, callForm: 'page' as const });
  switch (element) {
    case 'img':
      return page([...at('src'), ...all('srcset')]);
    case 'script': {
      if (context.svg) return page([]);
      const type = scriptType(attributes);
      return { addresses: RUNS.has(type) ? at('src') : [], callForm: type === 'module' ? 'page-module' : 'page' };
    }
    case 'source':
      return page([...(context.picture ? [] : at('src')), ...all('srcset')]);
    case 'video':
      return page([...at('src'), ...at('poster')]);
    case 'audio':
    case 'track':
    case 'embed':
    case 'frame':
      return page(at('src'));
    case 'iframe':
      return page(attributes.has('srcdoc') ? [] : at('src'));
    case 'object':
      return page(at('data'));
    case 'input':
      return page(keyword(attributes, 'type') === 'image' ? at('src') : []);
    case 'use':
    case 'image':
    case 'feimage':
      return page(context.svg ? at(attributes.has('href') ? 'href' : 'xlink:href') : []);
    case 'link': {
      const rel = word(attributes, 'rel').split(/[\t\n\f\r ]+/);
      const type = word(attributes, 'type').split(';')[0]!.trim();
      const stylesheet = rel.includes('stylesheet') && (type === '' || type === 'text/css');
      const href = stylesheet || rel.some((each) => LOADS.has(each)) ? at('href') : [];
      return page([...href, ...(rel.includes('preload') ? all('imagesrcset') : [])]);
    }
    case 'meta': {
      const named = META.test(word(attributes, 'property')) || META.test(word(attributes, 'name'));
      // `none` is how `msapplication-config` says that there is no file.
      const none = word(attributes, 'name') === 'msapplication-config' && word(attributes, 'content') === 'none';
      return page(named && !none ? at('content') : []);
    }
    default:
      return page([]);
  }
}

/** Follows `svg` and `picture` through the tags in the order of the text, because under an error of the tree no element holds another. */
function surroundings() {
  const open: string[] = [];
  const count = new Map<string, number>();
  const add = (name: string, by: number): void => void count.set(name, (count.get(name) ?? 0) + by);
  let foreign = 0;
  let html = 0;
  const context = (): Context => ({ svg: foreign > html, picture: (count.get('picture') ?? 0) > 0 });
  const change = (name: string, by: number): void => {
    add(name, by);
    if (name === 'svg') foreign += by;
    else if (BACK_TO_HTML.has(name)) html += by;
  };
  return {
    context,
    start(name: string, closed: boolean): void {
      const counts = name === 'picture' || (name === 'svg' && !closed) || (BACK_TO_HTML.has(name) && !closed && context().svg);
      if (!counts) return;
      open.push(name);
      change(name, 1);
    },
    end(name: string): void {
      if (!count.get(name)) return;
      for (;;) {
        const last = open.pop()!;
        change(last, -1);
        if (last === name) return;
      }
    },
  };
}

/** The uses of the elements of a page. The tree is walked without recursion, and into its errors: elements stand under them too. */
function elementUses(file: ParsedFile): DetectedDep[] {
  const uses: DetectedDep[] = [];
  const lineOf = lineReader(file.content);
  const around = surroundings();
  // The reader takes `<` before white space and a name for a tag, a browser for text.
  const isText = (tag: Node, at: number): boolean => !/[A-Za-z]/.test(file.content.charAt(tag.startIndex + at));
  const read = (tag: Node): void => {
    if (isText(tag, 1)) return;
    let element = '';
    const attributes = new Map<string, Node>();
    for (const child of tag.namedChildren) {
      if (child.type === 'tag_name') element = child.text.toLowerCase();
      if (child.type !== 'attribute') continue;
      const name = child.firstNamedChild?.text.toLowerCase();
      if (name !== undefined && !attributes.has(name)) attributes.set(name, child);
    }
    around.start(element, tag.type === 'self_closing_tag');
    const { addresses, callForm } = loads(element, attributes, around.context());
    for (const address of addresses) {
      const written = address.specifier.replace(/[\t\n\r]/g, '');
      if (NO_FILE.test(written)) continue;
      const template = isTemplateAddress(address.specifier);
      if (!template && (written.startsWith('#') || written.startsWith('?'))) continue;
      uses.push(single({ kind: 'path', specifier: address.specifier, callForm: template || address.unread ? 'computed' : callForm }, 'import', lineOf(address)));
    }
  };
  const cursor = file.tree.walk();
  try {
    for (;;) {
      const type = cursor.nodeType;
      if (TAGS.has(type)) read(cursor.currentNode);
      else if (type === 'end_tag' || type === 'erroneous_end_tag') {
        const tag = cursor.currentNode;
        const name = tag.firstNamedChild?.text.toLowerCase();
        if (name !== undefined && !isText(tag, 2)) around.end(name);
      }
      if (cursor.gotoFirstChild()) continue;
      while (!cursor.gotoNextSibling()) if (!cursor.gotoParent()) return uses;
    }
  } finally {
    cursor.delete();
  }
}

export const htmlExtractor: DependencyExtractor = {
  languages: new Set(['html']),
  rev: 1,
  declarations: () => [],
  uses: (file) => [...elementUses(file), ...templateTagUses(file)],
};
