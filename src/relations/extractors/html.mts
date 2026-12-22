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

const word = (attributes: Attributes, name: string): string => {
  const attribute = attributes.get(name);
  return attribute === undefined ? '' : (htmlAddress(attribute)?.specifier.toLowerCase() ?? '');
};

function scriptType(attributes: Attributes): string {
  if (attributes.has('type')) return word(attributes, 'type') || 'text/javascript';
  const language = word(attributes, 'language');
  return language === '' ? 'text/javascript' : `text/${language}`;
}

/** The addresses an element loads, and the form each is read in. */
function loads(element: string, attributes: Attributes): { addresses: HtmlAddress[]; callForm: PathCallForm } {
  const at = (name: string): HtmlAddress[] => {
    const attribute = attributes.get(name);
    const address = attribute === undefined ? undefined : htmlAddress(attribute);
    return address === undefined ? [] : [address];
  };
  const page = (addresses: HtmlAddress[]) => ({ addresses, callForm: 'page' as const });
  switch (element) {
    case 'img': {
      const srcset = attributes.get('srcset');
      return page([...at('src'), ...(srcset === undefined ? [] : srcsetAddresses(srcset))]);
    }
    case 'script': {
      const type = scriptType(attributes);
      return { addresses: RUNS.has(type) ? at('src') : [], callForm: type === 'module' ? 'page-module' : 'page' };
    }
    case 'iframe':
      return page(attributes.has('srcdoc') ? [] : at('src'));
    case 'frame':
      return page(at('src'));
    case 'link': {
      const stylesheet = word(attributes, 'rel').split(/[\t\n\f\r ]+/).includes('stylesheet');
      const type = word(attributes, 'type').split(';')[0]!.trim();
      return page(stylesheet && (type === '' || type === 'text/css') ? at('href') : []);
    }
    default:
      return page([]);
  }
}

/** The uses of the elements of a page. The tree is walked without recursion, and into its errors: elements stand under them too. */
function elementUses(file: ParsedFile): DetectedDep[] {
  const uses: DetectedDep[] = [];
  const lineOf = lineReader(file.content);
  const read = (tag: Node): void => {
    let element = '';
    const attributes = new Map<string, Node>();
    for (const child of tag.namedChildren) {
      if (child.type === 'tag_name') element = child.text.toLowerCase();
      if (child.type !== 'attribute') continue;
      const name = child.firstNamedChild?.text.toLowerCase();
      if (name !== undefined && !attributes.has(name)) attributes.set(name, child);
    }
    const { addresses, callForm } = loads(element, attributes);
    for (const address of addresses) {
      const written = address.specifier.replace(/[\t\n\r]/g, '');
      if (NO_FILE.test(written)) continue;
      const computed = isTemplateAddress(address.specifier);
      if (!computed && (written.startsWith('#') || written.startsWith('?'))) continue;
      uses.push(single({ kind: 'path', specifier: address.specifier, callForm: computed ? 'computed' : callForm }, 'import', lineOf(address)));
    }
  };
  const cursor = file.tree.walk();
  try {
    for (;;) {
      if (TAGS.has(cursor.nodeType)) read(cursor.currentNode);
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
