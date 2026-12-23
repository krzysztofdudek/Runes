import { single } from './types.mjs';
import { lineReader } from './lines.mjs';
import { htmlAddress, srcsetAddresses } from './html-address.mjs';
import { insideParts, isTemplateAddress, templateParts, templateTagUses } from './html-templates.mjs';
/** The nodes that hold the name and the attributes of an element. */
const TAGS = new Set(['start_tag', 'self_closing_tag', 'void_element']);
/** The script types a browser runs (the JavaScript MIME type essences of the MIME Sniffing Standard, and `module`). */
const RUNS = new Set(['module', ...['application', 'text'].flatMap((type) => ['ecmascript', 'javascript', 'x-ecmascript', 'x-javascript'].map((sub) => `${type}/${sub}`)), ...['javascript1.0', 'javascript1.1', 'javascript1.2', 'javascript1.3', 'javascript1.4', 'javascript1.5', 'jscript', 'livescript'].map((sub) => `text/${sub}`)]);
/** An address that names no file of its own. */
const NO_FILE = /^(?:data|blob|about|javascript):/i;
/** The words of `rel` that make a browser load the `href` of a link. A stylesheet is asked for its `type` besides. */
const LOADS = new Set(['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed', 'apple-touch-startup-image', 'mask-icon', 'manifest', 'modulepreload', 'preload', 'prefetch']);
/** The `property` or `name` of a `meta` whose `content` names a file of the page. */
const META = /^(?:(?:og:(?:image|video|audio))(?::url|:secure_url)?|twitter:image|msapplication-(?:tileimage|config|(?:square70x70|square150x150|wide310x150|square310x310)logo))$/;
/** The elements of `svg` and `math` whose content is HTML again. */
const HOLDS_HTML = { svg: new Set(['foreignobject', 'desc', 'title']), math: new Set(['mi', 'mo', 'mn', 'ms', 'mtext']) };
/** The start tags that end every open `svg` and `math` (HTML 13.2.6.5). */
const BREAKS_OUT = new Set('b big blockquote body br center code dd div dl dt em embed h1 h2 h3 h4 h5 h6 head hr i img li listing menu meta nobr ol p pre ruby s small span strong strike sub sup table tt u ul var'.split(' '));
/** The elements of HTML that hold text and no elements, but for `script` and `style`, whose text the reader finds by itself. */
const HOLDS_TEXT = new Set(['title', 'textarea', 'iframe', 'xmp', 'noembed', 'noframes', 'plaintext']);
/** The value of an attribute in lower case, white space at its ends taken off. */
const word = (attributes, name) => {
    const attribute = attributes.get(name);
    return attribute === undefined ? '' : (htmlAddress(attribute)?.specifier.toLowerCase() ?? '');
};
/** The text of a written value, quotes and all; undefined when the attribute has none. */
const written = (attributes, name) => attributes.get(name)?.namedChildren[1]?.text;
/** A keyword a browser compares without taking white space off; one written with a character reference is not read. */
const keyword = (attributes, name) => (/&|^["']?[\t\n\f\r ]|[\t\n\f\r ]["']?$/.test(written(attributes, name) ?? '') ? '' : word(attributes, name));
/** Whether a script of the page runs, and as what. Only a missing or empty `type` counts as none; `language` and `module` are taken as written, a JavaScript type without the white space at its ends. */
function scriptType(attributes) {
    const empty = (name) => ['', '""', "''"].includes(written(attributes, name) ?? '');
    if (attributes.has('type')) {
        if (empty('type'))
            return 'text/javascript';
        const type = word(attributes, 'type');
        return type === 'module' ? keyword(attributes, 'type') : type;
    }
    return empty('language') ? 'text/javascript' : `text/${keyword(attributes, 'language')}`;
}
/** The addresses an element loads, and the form each is read in. */
function loads(element, attributes, context) {
    const at = (name) => {
        const attribute = attributes.get(name);
        const address = attribute === undefined ? undefined : htmlAddress(attribute);
        return address === undefined ? [] : [address];
    };
    // Where a template fills in a part of the value, its commas and white space may not be those the browser cuts at.
    const all = (name) => {
        const attribute = attributes.get(name);
        if (attribute === undefined)
            return [];
        const [whole] = at(name);
        const addresses = srcsetAddresses(attribute);
        return whole !== undefined && [whole, ...addresses].some(({ specifier }) => isTemplateAddress(specifier)) ? [{ ...whole, filled: true }] : addresses;
    };
    const page = (addresses) => ({ addresses, callForm: 'page' });
    if (context.language !== 'html') {
        const drawn = context.language === 'svg' && (element === 'use' || element === 'image' || element === 'feimage');
        return page(drawn ? at(attributes.has('href') ? 'href' : 'xlink:href') : []);
    }
    switch (element) {
        case 'img':
            return page([...at('src'), ...all('srcset')]);
        case 'script': {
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
        case 'link': {
            const rel = word(attributes, 'rel').split(/[\t\n\f\r ]+/);
            const type = word(attributes, 'type').split(';')[0].trim();
            // Less in the browser loads the sheets it marks in these two ways itself.
            const stylesheet = rel.includes('stylesheet/less') || (rel.includes('stylesheet') && (type === '' || type === 'text/css' || type === 'text/less' || type === 'text/x-less'));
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
/** Whether nothing inside the element runs as the page stands. Its end tag closes it whatever stands open in it, and no end tag inside it closes what is around it. */
const holdsInert = (name, language) => language === 'html' && (name === 'template' || name === 'noscript');
/** Follows the open elements through the tags in the order of the text, because under an error of the tree no element holds another. */
function surroundings() {
    const open = [];
    const places = new Map();
    const pop = () => void places.get(open.pop().name).pop();
    return {
        /** Opens an element and says where it stands. */
        start(name, attributes, tag) {
            const breaksOut = BREAKS_OUT.has(name) || (name === 'font' && ['color', 'face', 'size'].some((each) => attributes.has(each)));
            if (breaksOut)
                while (open.length > 0 && open[open.length - 1].holds !== 'html')
                    pop();
            const parent = open[open.length - 1];
            const around = parent?.holds ?? 'html';
            const starts = name === 'svg' || name === 'math';
            const language = starts && (around === 'html' || (name === 'svg' && parent.name === 'annotation-xml')) ? name : around;
            const context = { language, picture: parent?.picture ?? false, inert: parent?.inert ?? false };
            if (tag === 'void_element' || (tag === 'self_closing_tag' && language !== 'html'))
                return context;
            const encoded = name === 'annotation-xml' && ['text/html', 'application/xhtml+xml'].includes(keyword(attributes, 'encoding'));
            const holds = language !== 'html' && (HOLDS_HTML[language].has(name) || (language === 'math' && encoded)) ? 'html' : language;
            const hidden = holdsInert(name, language);
            const walled = hidden || (language === 'html' && parent !== undefined && parent.language !== 'html');
            const picture = name === 'picture' || (context.picture && name !== 'video' && name !== 'audio');
            if (!places.has(name))
                places.set(name, []);
            places.get(name).push(open.length);
            const inert = context.inert || hidden;
            open.push({ name, language, holds, picture, inert, reach: walled ? open.length : (parent?.reach ?? 0) });
            return context;
        },
        end(name) {
            // What follows `</head>` or `</body>` is still read into the element that was open.
            if (name === 'head' || name === 'body' || name === 'html')
                return;
            if (name === 'p' || name === 'br')
                while (open.length > 0 && open[open.length - 1].holds !== 'html')
                    pop();
            const place = places.get(name)?.at(-1);
            if (place === undefined || (place < open[open.length - 1].reach && !holdsInert(name, open[place].language)))
                return;
            while (open.length > place)
                pop();
        },
    };
}
/** The uses of the elements of a page. The tree is walked without recursion, and into its errors: elements stand under them too. */
function elementUses(file, parts) {
    const uses = [];
    const lineOf = lineReader(file.content);
    const around = surroundings();
    // Whether a `<base href>` of the page stands before what is read now.
    let based = false;
    // A browser drops a tag that the file ends in.
    const lastClosed = file.content.lastIndexOf('>');
    // Up to here a browser reads text where the reader reads tags.
    let textEnd = 0;
    // The reader takes `<` before white space and a name for a tag, a browser for text.
    const isText = (tag, at) => !/[A-Za-z]/.test(file.content.charAt(tag.startIndex + at));
    const inside = (index) => insideParts(parts, index);
    const read = (tag) => {
        if (tag.startIndex < textEnd || tag.startIndex > lastClosed || isText(tag, 1))
            return;
        let element = '';
        const attributes = new Map();
        for (const child of tag.namedChildren) {
            if (child.type === 'tag_name')
                element = child.text.toLowerCase();
            if (child.type !== 'attribute')
                continue;
            const name = child.firstNamedChild?.text.toLowerCase();
            if (name === undefined)
                continue;
            const first = attributes.get(name);
            // Words between the marks of a template look like attributes to the reader, so one outside them goes before.
            if (first === undefined || (inside(first.startIndex) && !inside(child.startIndex)))
                attributes.set(name, child);
        }
        const context = around.start(element, attributes, tag.type);
        // HTML closes no element with `/>`, so the text of `<iframe />` lasts to an end tag or the end of the page.
        if (tag.type === 'self_closing_tag' && context.language === 'html' && HOLDS_TEXT.has(element)) {
            const end = new RegExp(`</${element}[\\t\\n\\f\\r />]`, 'gi');
            end.lastIndex = tag.endIndex;
            textEnd = end.exec(file.content)?.index ?? file.content.length;
        }
        const { addresses, callForm } = loads(element, attributes, context);
        const hidden = inside(tag.startIndex);
        if (element === 'base' && context.language === 'html' && !context.inert && !hidden && attributes.has('href'))
            based = true;
        for (const address of addresses) {
            const written = address.specifier.replace(/[\t\n\r]/g, '');
            const template = address.filled === true || isTemplateAddress(address.specifier);
            if (!address.filled && (NO_FILE.test(written) || (!template && /^[#?]/.test(written))))
                continue;
            const computed = template || address.unread === true || hidden || inside(address.startIndex);
            uses.push(single({ kind: 'path', specifier: address.specifier, callForm: computed ? 'computed' : based ? 'page-base' : callForm }, 'import', lineOf(address)));
        }
    };
    const cursor = file.tree.walk();
    try {
        for (;;) {
            const type = cursor.nodeType;
            if (TAGS.has(type))
                read(cursor.currentNode);
            else if (type === 'end_tag' || type === 'erroneous_end_tag') {
                const tag = cursor.currentNode;
                const name = tag.firstNamedChild?.text.toLowerCase();
                if (name !== undefined && tag.startIndex >= textEnd && !isText(tag, 2))
                    around.end(name);
            }
            if (cursor.gotoFirstChild())
                continue;
            while (!cursor.gotoNextSibling())
                if (!cursor.gotoParent())
                    return uses;
        }
    }
    finally {
        cursor.delete();
    }
}
export const htmlExtractor = {
    languages: new Set(['html']),
    rev: 2,
    declarations: () => [],
    uses: (file) => {
        const parts = templateParts(file.content);
        return [...elementUses(file, parts), ...templateTagUses(file, parts)];
    },
};
