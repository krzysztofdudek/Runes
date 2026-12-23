import path from 'node:path';
const SFC_EXTENSIONS = new Set(['.vue', '.svelte']);
const PAGE_EXTENSIONS = new Set(['.html', '.htm']);
/** Elements whose content an HTML tokenizer reads as raw text, where a `<!--` is text. */
const RAW_TEXT_ELEMENTS = new Set(['iframe', 'noembed', 'noframes', 'noscript', 'style', 'textarea', 'title', 'xmp']);
/**
 * The `<script>` elements of a component, in document order. The markup is read as an
 * HTML tokenizer reads it: a `<!--` starts a comment only in markup text, so inside an
 * attribute value, a raw-text element, a Svelte `{…}` expression or a script body it is
 * text. A comment is skipped whole, and a `<!--` with no `-->` after it is text too.
 */
function scriptElements(content, svelte) {
    const elements = [];
    const scriptOpen = /<script\b([^>]*)>/iy;
    const scriptClose = /<\/script\s*>/gi;
    const tagName = /[A-Za-z][^\s/>]*/y;
    let i = 0;
    let inTag = false;
    let quote = '';
    let previous = '';
    let name = '';
    let raw = '';
    let depth = 0;
    let stringQuote = '';
    // A search that finds no `-->` settles it for the rest of the component: no later `<!--` has one either.
    let noClose = false;
    // An opening tag needs a `>` after it, and its attributes reach to the first one, so none can start after the last `>`; trying one there would read to the end of the component every time.
    const lastClose = content.lastIndexOf('>');
    while (i < content.length) {
        if (content[i] === '<' && i < lastClose) {
            scriptOpen.lastIndex = i;
            const open = scriptOpen.exec(content);
            if (open !== null) {
                const contentStart = i + open[0].length;
                scriptClose.lastIndex = contentStart;
                const close = scriptClose.exec(content);
                if (close === null)
                    break;
                elements.push({ attributes: open[1], startIndex: i, contentStart, contentEnd: close.index });
                i = close.index + close[0].length;
                inTag = false;
                quote = '';
                raw = '';
                depth = 0;
                stringQuote = '';
                continue;
            }
        }
        const c = content[i];
        if (raw !== '') {
            if (c === '<' && content.slice(i + 1, i + 2 + raw.length).toLowerCase() === `/${raw}`)
                raw = '';
            i++;
        }
        else if (depth > 0) {
            if (stringQuote !== '') {
                if (c === '\\')
                    i++;
                else if (c === stringQuote)
                    stringQuote = '';
            }
            else if (c === '"' || c === "'" || c === '`') {
                stringQuote = c;
            }
            else if (c === '{') {
                depth++;
            }
            else if (c === '}') {
                depth--;
            }
            i++;
        }
        else if (inTag) {
            const before = previous;
            if (!/\s/.test(c))
                previous = c;
            if (quote !== '') {
                if (c === quote)
                    quote = '';
            }
            else if ((c === '"' || c === "'") && before === '=') {
                quote = c;
            }
            else if (svelte && c === '{') {
                depth = 1;
            }
            else if (c === '>') {
                inTag = false;
                raw = RAW_TEXT_ELEMENTS.has(name) ? name : '';
            }
            i++;
        }
        else if (!noClose && content.startsWith('<!--', i)) {
            // `<!-->` and `<!--->` end the comment at once, as HTML reads them.
            const end = content.indexOf('-->', i + 2);
            if (end === -1)
                noClose = true;
            i = end === -1 ? i + 4 : end + 3;
        }
        else if (svelte && c === '{') {
            depth = 1;
            i++;
        }
        else {
            tagName.lastIndex = i + 1;
            const tag = c === '<' ? tagName.exec(content) : null;
            if (tag === null) {
                i++;
            }
            else {
                inTag = true;
                previous = '';
                name = tag[0].toLowerCase();
                i += 1 + tag[0].length;
            }
        }
    }
    return elements;
}
const ATTRIBUTE = /([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
/** The attributes of an element by name, their values as written; the first of two with one name counts. */
function attributesOf(text) {
    const attributes = new Map();
    for (const m of text.matchAll(ATTRIBUTE)) {
        if (!attributes.has(m[1]))
            attributes.set(m[1], m[2] ?? m[3] ?? m[4] ?? '');
    }
    return attributes;
}
/** Elements that have no closing tag, so they never hold another element. */
const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const REGEX_AFTER = new Set(['', ...'([{,;=:?!&|+-*%<>~^']);
/** The end of a Svelte expression: the place after the `}` that closes the one opened before `start`, or the end of the text. Strings, templates, comments and regular expressions are read as JavaScript has them. */
function expressionEnd(content, start) {
    const open = ['{'];
    let before = '';
    // A regular expression that does not end on its line settles it for the rest of that line.
    let noRegexBefore = 0;
    let i = start;
    while (i < content.length) {
        const c = content[i];
        if (open[open.length - 1] === '`') {
            if (c === '\\')
                i++;
            else if (c === '`')
                open.pop();
            else if (c === '$' && content[i + 1] === '{') {
                open.push('{');
                before = '';
                i++;
            }
            i++;
            continue;
        }
        if (c === '}') {
            open.pop();
            if (open.length === 0)
                return i + 1;
        }
        else if (c === '{' || c === '`') {
            open.push(c);
        }
        else if (c === '"' || c === "'") {
            for (i++; i < content.length && content[i] !== c && !/[\r\n]/.test(content[i]); i++)
                if (content[i] === '\\')
                    i++;
        }
        else if (c === '/' && content[i + 1] === '/') {
            while (i < content.length && !/[\r\n]/.test(content[i]))
                i++;
            continue;
        }
        else if (c === '/' && content[i + 1] === '*') {
            const end = content.indexOf('*/', i + 2);
            if (end === -1)
                return content.length;
            i = end + 2;
            continue;
        }
        else if (c === '/' && i >= noRegexBefore && REGEX_AFTER.has(before)) {
            let inClass = false;
            let end = i + 1;
            while (end < content.length && !/[\r\n]/.test(content[end]) && (inClass || content[end] !== '/')) {
                if (content[end] === '\\')
                    end++;
                else if (content[end] === '[')
                    inClass = true;
                else if (content[end] === ']')
                    inClass = false;
                end++;
            }
            if (content[end] === '/')
                i = end;
            else
                noRegexBefore = end;
        }
        if (!/\s/.test(c))
            before = c;
        i++;
    }
    return content.length;
}
/** The end of an element's raw text: where its closing tag starts, or -1. Svelte wants `</style>` as written, Vue takes any case and anything up to the `>`. */
function rawTextEnd(content, name, start, svelte) {
    const literal = name.replace(/[^\w-]/g, '\\$&');
    const close = svelte ? new RegExp(`</${literal}\\s*>`, 'g') : new RegExp(`</${literal}[\\s>]`, 'gi');
    close.lastIndex = start;
    return close.exec(content)?.index ?? -1;
}
/**
 * The `<script>` elements of a component and its own `<style>` elements, read as the
 * compilers of Vue and Svelte read them. A style is the component's own only where no
 * element and no Svelte block is open around it. Text in a comment, an expression, an
 * attribute or a raw-text element is no element, and in Vue every element at the top
 * level but an HTML `<template>` is raw text. `sfcScriptView` does not ask here: its
 * answers are a promise, and it takes a `<script` in some of those places too.
 */
function componentElements(content, svelte) {
    const elements = [];
    const next = svelte ? /[<{]/g : /<|\{\{/g;
    const tagName = /[A-Za-z][^\s/>]*/y;
    const blockOpen = /\{\s*#(?:if|each|await|key|snippet)\b/y;
    const blockClose = /\{\s*\/(?:if|each|await|key|snippet)\s*\}/y;
    const openElements = [];
    const openCount = new Map();
    let blocks = 0;
    // A search that finds no end settles it for the rest of the component.
    let noCommentEnd = false;
    let noInterpolationEnd = false;
    let i = 0;
    for (;;) {
        next.lastIndex = i;
        const found = next.exec(content);
        if (found === null)
            return elements;
        i = found.index;
        if (found[0] === '{{') {
            const end = noInterpolationEnd ? -1 : content.indexOf('}}', i + 2);
            noInterpolationEnd = end === -1;
            i = end === -1 ? i + 2 : end + 2;
            continue;
        }
        if (found[0] === '{') {
            blockClose.lastIndex = i;
            if (blockClose.test(content)) {
                if (blocks > 0)
                    blocks--;
                i = blockClose.lastIndex;
                continue;
            }
            blockOpen.lastIndex = i;
            const block = blockOpen.test(content);
            if (block)
                blocks++;
            i = expressionEnd(content, block ? blockOpen.lastIndex : i + 1);
            continue;
        }
        if (content.startsWith('<!--', i)) {
            // `<!-->` and `<!--->` end the comment at once, as HTML reads them.
            const end = noCommentEnd ? -1 : content.indexOf('-->', i + 2);
            noCommentEnd = end === -1;
            i = end === -1 ? i + 4 : end + 3;
            continue;
        }
        if (content[i + 1] === '/') {
            tagName.lastIndex = i + 2;
            const closed = tagName.exec(content)?.[0];
            // A closing tag closes the elements left open inside its own; one that closes nothing is passed over.
            if (closed !== undefined && (openCount.get(closed) ?? 0) > 0) {
                let popped;
                do {
                    popped = openElements.pop();
                    openCount.set(popped, openCount.get(popped) - 1);
                } while (popped !== closed);
            }
            i += 2;
            continue;
        }
        tagName.lastIndex = i + 1;
        const name = tagName.exec(content)?.[0];
        if (name === undefined) {
            i++;
            continue;
        }
        const startIndex = i;
        const attributesStart = i + 1 + name.length;
        let quote = '';
        let before = '';
        let unquoted = false;
        for (i = attributesStart; i < content.length && (quote !== '' || content[i] !== '>'); i++) {
            const c = content[i];
            if (svelte && c === '{') {
                i = expressionEnd(content, i + 1) - 1;
                before = '}';
            }
            else if (quote !== '') {
                if (c === quote)
                    quote = '';
            }
            else if (/\s/.test(c)) {
                unquoted = false;
            }
            else {
                if (before === '=' && !unquoted) {
                    if (c === '"' || c === "'")
                        quote = c;
                    else
                        unquoted = true;
                }
                before = c;
            }
        }
        if (i >= content.length)
            return elements;
        // In Vue, as in HTML, a `/` at the end of a value without quotes belongs to the value.
        const selfClosing = before === '/' && (svelte || !unquoted);
        const attributes = content.slice(attributesStart, i);
        const contentStart = i + 1;
        let contentEnd = contentStart;
        i = contentStart;
        const topLevel = openElements.length === 0 && blocks === 0;
        if (!selfClosing) {
            const block = !svelte && topLevel && (name !== 'template' || !['', 'html'].includes(attributesOf(attributes).get('lang') ?? ''));
            if (block || name === 'script' || name === 'style' || name === 'textarea' || (!svelte && name === 'title')) {
                contentEnd = rawTextEnd(content, name, contentStart, svelte);
                if (contentEnd === -1)
                    return elements;
                i = contentEnd + 2 + name.length;
            }
            else if (!VOID_ELEMENTS.has(name)) {
                openElements.push(name);
                openCount.set(name, (openCount.get(name) ?? 0) + 1);
            }
        }
        if (name === 'script' || (name === 'style' && topLevel))
            elements.push({ name, attributes: attributesOf(attributes), startIndex, contentStart, contentEnd });
    }
}
/** What opens a comment or braces of a template tool, as `html-templates.mts` reads them. This file uses nothing, so the rule is written twice, and a test holds the two level. */
const TEMPLATE_OPEN = /\{\{-?\s*\/\*|\{\{!?--|<%--|<#--|\{#|\{\*(?=[\s*])|@\*|#\*|\{%[-+]?\s*comment(?![\w-])|\{\{|\{%|<%|<\?/g;
const TEMPLATE_COMMENT = { '{{/*': '*/', '{{--': '--}}', '<%--': '--%>', '<#--': '-->', '{#{#': '#}', '{*{*': '*}', '@*@*': '*@', '#*#*': '*#', '{%nt': 'endcomment' };
const TEMPLATE_BRACES = { '{{': '}}', '{%': '%}', '<%': '%>', '<?': '?>' };
/** A string, which may hold braces, or braces that open again. */
const IN_BRACES = /"(?:[^"\\\n]|\\.)*"?|`[^`]*`?|'(?:[^'\\\n]|\\.)*'?|\{\{-?/g;
/** The comments and braces of a template in a text, in order, each as its first and last place. */
function templateRanges(content) {
    const ranges = [];
    const closes = new Map();
    const closeFrom = (mark, from) => {
        if (mark === undefined)
            return -1;
        let close = closes.get(mark);
        if (close === undefined || (close >= 0 && close < from))
            closes.set(mark, (close = content.indexOf(mark, from)));
        return close;
    };
    const opens = new RegExp(TEMPLATE_OPEN);
    for (let open = opens.exec(content); open !== null; open = opens.exec(content)) {
        const mark = open[0].slice(0, 2);
        const comment = TEMPLATE_COMMENT[mark + open[0].slice(-2)];
        const commentEnd = closeFrom(comment, opens.lastIndex);
        let start = open.index;
        if (commentEnd >= 0) {
            opens.lastIndex = commentEnd + comment.length;
        }
        else {
            const close = closeFrom(TEMPLATE_BRACES[mark], open.index + 2);
            if (close < 0) {
                opens.lastIndex = open.index + 2;
                continue;
            }
            // `{{` of a script or of plain text may stand unclosed before the braces that really close here.
            if (mark === '{{') {
                const text = content.slice(open.index, close);
                const inside = new RegExp(IN_BRACES);
                inside.lastIndex = text[2] === '-' ? 3 : 2;
                for (let m = inside.exec(text); m !== null; m = inside.exec(text))
                    if (m[0].startsWith('{{'))
                        start = open.index + m.index;
            }
            opens.lastIndex = close + 2;
        }
        ranges.push([start, opens.lastIndex]);
    }
    return ranges;
}
/** A tag name, from the letter after `<` or `</`. */
const TAG_NAME = /[^\t\n\f\r />]+/y;
/** The next attribute of a tag, or its `>`: name, then the value in double quotes, in single quotes or bare. A name may start with `=`, as a browser reads it. */
const TAG_PIECE = /[\t\n\f\r /]*(?:(>)|([^\t\n\f\r />][^\t\n\f\r />=]*)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)("?)|'([^']*)('?)|([^\t\n\f\r >]*)))?)/y;
const COMMENT_END = /--!?>/g;
const SCRIPT_MARK = /<!--|-->|<\/?script(?=[\t\n\f\r />])/gi;
/** The elements of HTML whose content is text. `noscript` is not one of them: what it holds is read as elements. */
const TEXT_ELEMENTS = new Set(['iframe', 'noembed', 'noframes', 'style', 'textarea', 'title', 'xmp']);
/** The elements of `svg` and `math` whose content is HTML again. */
const HOLDS_HTML = { svg: new Set(['foreignobject', 'desc', 'title']), math: new Set(['mi', 'mo', 'mn', 'ms', 'mtext']) };
/** The start tags that end every open `svg` and `math`. */
const BREAKS_OUT = new Set('b big blockquote body br center code dd div dl dt em embed h1 h2 h3 h4 h5 h6 head hr i img li listing menu meta nobr ol p pre ruby s small span strong strike sub sup table tt u ul var'.split(' '));
/** Whether nothing inside the element runs as the page stands. Its end tag closes it whatever stands open in it. */
const holdsInert = ({ name, namespace }) => namespace === 'html' && (name === 'template' || name === 'noscript');
/** Where a script ends: at the `</script` an HTML tokenizer takes, which after `<!--` and a second `<script` is not the first one. */
function scriptEnd(content, start) {
    const mark = new RegExp(SCRIPT_MARK);
    mark.lastIndex = start;
    let state = 'data';
    for (let m = mark.exec(content); m !== null; m = mark.exec(content)) {
        if (m[0] === '<!--') {
            if (state === 'data')
                state = 'escaped';
            // The dashes that open it may close it too: `<!-->`.
            mark.lastIndex = m.index + 2;
        }
        else if (m[0] === '-->') {
            state = 'data';
        }
        else if (m[0][1] === '/') {
            if (state !== 'double')
                return m.index;
            state = 'escaped';
        }
        else if (state === 'escaped')
            state = 'double';
    }
    return -1;
}
/**
 * The tags of a page as an HTML tokenizer finds them, with as much of the tree builder as says how the text after a tag is read: the elements whose content is text, `svg` and `math` with what is HTML again inside them, `<template>` and `<noscript>`. A tag inside a comment or braces of a template is passed over, and a comment nobody closed takes the rest of the page.
 */
function readPage(content) {
    const elements = [];
    const styles = [];
    const ranges = templateRanges(content);
    let range = 0;
    const open = [];
    const places = new Map();
    const pop = () => void places.get(open.pop().name).pop();
    const breakOut = () => {
        while (open.length > 0 && open[open.length - 1].holds !== 'html')
            pop();
    };
    let i = content.indexOf('<');
    while (i >= 0) {
        while (range < ranges.length && ranges[range][1] <= i)
            range++;
        if (range < ranges.length && ranges[range][0] <= i) {
            i = content.indexOf('<', ranges[range][1]);
            continue;
        }
        const around = open[open.length - 1]?.holds ?? 'html';
        const ending = content[i + 1] === '/';
        const letter = i + (ending ? 2 : 1);
        if (!/[A-Za-z]/.test(content.charAt(letter))) {
            let end;
            if (content.startsWith('<!--', i)) {
                // `<!-->` and `<!--->` end the comment at once.
                const short = /-?>/y;
                short.lastIndex = i + 4;
                const close = new RegExp(COMMENT_END);
                close.lastIndex = i + 4;
                end = short.test(content) ? short.lastIndex : close.exec(content) === null ? -1 : close.lastIndex;
            }
            else if (around !== 'html' && content.startsWith('<![CDATA[', i)) {
                const close = content.indexOf(']]>', i + 9);
                end = close < 0 ? -1 : close + 3;
            }
            else if (ending || content[i + 1] === '!' || content[i + 1] === '?') {
                const close = content.indexOf('>', i + 2);
                end = close < 0 ? -1 : close + 1;
            }
            else
                end = i + 1;
            if (end < 0)
                break;
            i = content.indexOf('<', end);
            continue;
        }
        const tagName = new RegExp(TAG_NAME);
        tagName.lastIndex = letter;
        const name = tagName.exec(content)[0].toLowerCase();
        const attributes = new Map();
        let at = tagName.lastIndex;
        let style;
        // The first part of a template that ends after the last `style` value began.
        let near = range;
        let closedAt = -1;
        // Where the last value without quotes ends: a `/` before the `>` is a part of it.
        let bareEnd = -1;
        const piece = new RegExp(TAG_PIECE);
        for (;;) {
            piece.lastIndex = at;
            const m = piece.exec(content);
            if (m === null)
                break;
            at = piece.lastIndex;
            if (m[1] !== undefined) {
                closedAt = at;
                break;
            }
            const quoted = m[3] ?? m[5];
            // A quote nobody closed takes the rest of the page, and the tag with it.
            if (quoted !== undefined && (m[4] ?? m[6]) === '')
                break;
            if (m[7])
                bareEnd = at;
            const attribute = m[2].toLowerCase();
            const value = quoted ?? m[7] ?? '';
            if (attribute === 'style' && style === undefined) {
                const end = quoted === undefined ? at : at - 1;
                const start = end - value.length;
                while (near < ranges.length && ranges[near][1] <= start)
                    near++;
                // One written inside a comment or braces of a template is none, so the next one counts.
                if (near === ranges.length || ranges[near][0] >= start)
                    style = { start, end };
            }
            if (!attributes.has(attribute))
                attributes.set(attribute, value);
        }
        // A browser drops a tag that the file ends in, and a script it was to close never runs.
        if (closedAt < 0) {
            const last = elements.at(-1);
            if (ending && last?.name === 'script' && last.contentEnd === i)
                last.closed = false;
            break;
        }
        if (ending) {
            if (name === 'p' || name === 'br')
                breakOut();
            // What follows `</head>` or `</body>` is still read into the element that was open.
            const place = name === 'head' || name === 'body' || name === 'html' ? undefined : places.get(name)?.at(-1);
            if (place !== undefined && (place >= open[open.length - 1].reach || holdsInert(open[place])))
                while (open.length > place)
                    pop();
            i = content.indexOf('<', closedAt);
            continue;
        }
        if (BREAKS_OUT.has(name) || (name === 'font' && ['color', 'face', 'size'].some((each) => attributes.has(each))))
            breakOut();
        const parent = open[open.length - 1];
        const outer = parent?.holds ?? 'html';
        const starts = name === 'svg' || name === 'math';
        const namespace = starts && (outer === 'html' || (name === 'svg' && parent.name === 'annotation-xml')) ? name : outer;
        const selfClosing = namespace !== 'html' && content[closedAt - 2] === '/' && bareEnd !== closedAt - 1;
        if (style !== undefined && style.end > style.start) {
            const parts = [];
            for (let k = near; k < ranges.length && ranges[k][0] < style.end; k++)
                parts.push(ranges[k]);
            styles.push({ ...style, parts });
        }
        const inert = parent?.inert ?? false;
        if (!selfClosing && !(namespace === 'html' && VOID_ELEMENTS.has(name))) {
            const encoded = name === 'annotation-xml' && /^(?:text\/html|application\/xhtml\+xml)$/i.test(attributes.get('encoding') ?? '');
            const holds = namespace !== 'html' && (HOLDS_HTML[namespace].has(name) || (namespace === 'math' && encoded)) ? 'html' : namespace;
            const hidden = holdsInert({ name, namespace });
            const walled = hidden || (namespace === 'html' && parent !== undefined && parent.namespace !== 'html');
            if (!places.has(name))
                places.set(name, []);
            places.get(name).push(open.length);
            open.push({ name, namespace, holds, inert: inert || hidden, reach: walled ? open.length : (parent?.reach ?? 0) });
        }
        let contentEnd = closedAt;
        let next = closedAt;
        let closed = true;
        let mixed = false;
        const element = name === 'script' || name === 'style' || name === 'base';
        if (namespace === 'html') {
            if (name === 'plaintext')
                next = content.length;
            else if (name === 'script' || TEXT_ELEMENTS.has(name)) {
                let end;
                if (name === 'script')
                    end = scriptEnd(content, closedAt);
                else {
                    const close = new RegExp(`</${name}(?=[\\t\\n\\f\\r />])`, 'gi');
                    close.lastIndex = closedAt;
                    end = close.exec(content)?.index ?? -1;
                }
                closed = end >= 0;
                contentEnd = next = closed ? end : content.length;
            }
        }
        else if (element && !selfClosing) {
            // Inside `svg` and `math` the content is read as markup, so its text ends at the first `<` that opens no CDATA section.
            contentEnd = content.indexOf('<', closedAt);
            while (contentEnd >= 0 && content.startsWith('<![CDATA[', contentEnd)) {
                const end = content.indexOf(']]>', contentEnd + 9);
                contentEnd = end < 0 ? -1 : content.indexOf('<', end + 3);
            }
            closed = contentEnd >= 0;
            if (closed) {
                const close = new RegExp(`</${name}(?=[\\t\\n\\f\\r />])`, 'iy');
                close.lastIndex = contentEnd;
                mixed = !close.test(content);
            }
            else
                contentEnd = content.length;
        }
        if (element && (name !== 'base' || (namespace === 'html' && !inert))) {
            elements.push({ name, attributes, startIndex: i, contentStart: closedAt, contentEnd: name === 'base' ? closedAt : contentEnd, namespace, inert, closed, mixed });
        }
        i = content.indexOf('<', next);
    }
    return { elements, styles };
}
/** The `<script>`, `<style>` and `<base>` elements of a page, or the `<script>` and `<style>` elements of a component, in the order of the text. A page gives no script that stands in `math` or in a `<template>` or a `<noscript>`, and no base that does not count. `svelte` reads `{…}` as a Svelte expression. */
export function findElements(content, kind, svelte = false) {
    if (kind === 'component')
        return componentElements(content, svelte);
    return readPage(content).elements
        .filter((element) => element.name !== 'script' || (!element.inert && element.namespace !== 'math'))
        .map(({ name, attributes, startIndex, contentStart, contentEnd }) => ({ name, attributes, startIndex, contentStart, contentEnd }));
}
const SRC_ATTRIBUTE = /(?<=\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const SRC_RELATIVE = /^\.\.?\/[^"'\\\r\n]*$/;
// The tools add no ending to the `src` of a style and look in no folder for it, as they do for an `@import`.
const STYLE_ENDING = /\.(?:css|scss|sass|less|styl|stylus|pcss|postcss|sss)(?:[?#]|$)/i;
// An LF, or a CR that no LF follows: the end of a line, as an editor shows it.
const LINE_END = /\n|\r(?!\n)/;
/**
 * The import an element with a relative `src` and no body stands for, as `import "<src>";`.
 * It is written over the element's own tag, and only where it fits on the line the tag
 * starts on: the view must keep every line of the component where it was.
 */
function srcImport(element, content) {
    const m = SRC_ATTRIBUTE.exec(element.attributes);
    return overTag(element, content, 'import', m?.[1] ?? m?.[2] ?? m?.[3]);
}
function overTag(element, content, keyword, src) {
    if (content.slice(element.contentStart, element.contentEnd).trim() !== '')
        return undefined;
    if (src === undefined || !SRC_RELATIVE.test(src))
        return undefined;
    const text = `${keyword} "${src}";`;
    // Looked for in the tag alone: a search to the end of the line would read a long line once for every element on it.
    const tag = content.slice(element.startIndex, element.contentStart);
    const lineEnd = tag.search(LINE_END);
    return text.length <= (lineEnd === -1 ? tag.length : lineEnd) ? text : undefined;
}
/** The component with every character a space but the line ends. */
function blank(content) {
    return content.replace(/[^\n\r]|\r(?=\n)/g, ' ');
}
/** The text over its blank: `text` written at `start` in place of as many spaces. */
function written(blanked, start, text) {
    return blanked.slice(0, start) + text + blanked.slice(start + text.length);
}
const STYLE_LANGUAGES = new Map([[undefined, 'css'], ['css', 'css'], ['postcss', 'css'], ['scss', 'scss'], ['less', 'less']]);
/** One view for each `<style>` element of a component in a language Runes reads. A `src` with nothing inside stands for the stylesheet it names, as a CSS `@import` written over the element's own tag. */
function styleViews(filePath, content, svelte) {
    const views = [];
    let blanked;
    for (const element of findElements(content, 'component', svelte)) {
        if (element.name !== 'style')
            continue;
        const language = STYLE_LANGUAGES.get(element.attributes.get('lang'));
        if (language === undefined)
            continue;
        // A preprocessor of Svelte also takes the language from `type`, which is not read, so another type is left alone.
        const type = element.attributes.get('type');
        if (svelte && type !== undefined && type !== 'text/css')
            continue;
        const src = element.attributes.get('src');
        if (src === undefined) {
            blanked ??= blank(content);
            views.push({ language, parsePath: `${filePath}.${language}`, content: written(blanked, element.contentStart, content.slice(element.contentStart, element.contentEnd)) });
            continue;
        }
        const injected = STYLE_ENDING.test(src) ? overTag(element, content, '@import', src) : undefined;
        if (injected === undefined)
            continue;
        blanked ??= blank(content);
        views.push({ language: 'css', parsePath: `${filePath}.css`, content: written(blanked, element.startIndex, injected) });
    }
    return views;
}
/** The script types a browser runs: the JavaScript MIME type essences and `module`. */
const RUNS = new Set(['module', ...['application', 'text'].flatMap((type) => ['ecmascript', 'javascript', 'x-ecmascript', 'x-javascript'].map((sub) => `${type}/${sub}`)), ...['javascript1.0', 'javascript1.1', 'javascript1.2', 'javascript1.3', 'javascript1.4', 'javascript1.5', 'jscript', 'livescript'].map((sub) => `text/${sub}`)]);
/** A script with `for` and `event` runs only when they name the load of the window. */
function forOtherEvent(attributes) {
    const on = attributes.get('for');
    const event = attributes.get('event');
    return on !== undefined && event !== undefined && !(on.trim().toLowerCase() === 'window' && /^onload(?:\(\))?$/i.test(event.trim()));
}
/** Whether a browser runs what stands between the tags of a script. A value with a character reference is not read, so such a script gives no view. */
function runsInline({ attributes, namespace }) {
    if (namespace === 'math')
        return false;
    // A script of SVG names its file by `href` and passes `src` and `nomodule` over.
    if (namespace === 'svg') {
        if (attributes.has('href') || attributes.has('xlink:href'))
            return false;
    }
    else if (attributes.has('src') || (attributes.has('nomodule') && attributes.get('type')?.toLowerCase() !== 'module') || forOtherEvent(attributes))
        return false;
    const type = attributes.get('type');
    const language = namespace === 'html' ? attributes.get('language') : undefined;
    if (type === '' || (type === undefined && !language))
        return true;
    if (type === undefined)
        return RUNS.has(`text/${language.toLowerCase()}`) && language.toLowerCase() !== 'module';
    const written = type.toLowerCase();
    if (written === 'module')
        return true;
    const essence = written.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '');
    return essence !== 'module' && RUNS.has(essence);
}
/** The text of a script or a style of SVG as the browser reads it, where this can be told without reading references and elements: with no `<` and no `&` outside one CDATA section that holds it all. */
function foreignText(body) {
    const wrapped = /^\s*<!\[CDATA\[/.exec(body);
    if (wrapped !== null) {
        const end = body.indexOf(']]>', wrapped[0].length);
        return end >= 0 && body.slice(end + 3).trim() === '' ? [wrapped[0].length, end] : undefined;
    }
    return /[<&]/.test(body) ? undefined : [0, body.length];
}
const STYLE_REFERENCE = /&(?:#[xX]([0-9a-fA-F]+);?|#([0-9]+);?|(amp|lt|gt|quot|nbsp|AMP|LT|GT|QUOT)(?:;|(?![=0-9A-Za-z]))|(apos);|([0-9A-Za-z]+;))/y;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', AMP: '&', LT: '<', GT: '>', QUOT: '"' };
/**
 * The value of a `style` attribute with its references read, as long as it was written and with every line end in place. What a reference takes more than its character is made up with spaces: before a quote that opens a string and after one that closes it, so the text of the string starts where it was written, and at the end of its line for any other.
 *
 * A comment or braces of a template between the values read as spaces. In a string or in parentheses they may be a part of an address, so there they leave no text.
 *
 * undefined: the value cannot stand in a rule of its own. It holds a named reference Runes does not read, or other braces, an `@` outside `url(…)`, or a string, a comment, a parenthesis or a bracket that does not end inside it, which a browser would end at the attribute and a stylesheet would not.
 */
function styleText(content, { start, end, parts }) {
    const value = content.slice(start, end);
    let out = '';
    let owed = 0;
    let quote = '';
    let comment = false;
    // What closes the parentheses and brackets open here.
    const closers = [];
    let address = false;
    let part = 0;
    // The last characters given, kept apart because asking `out` for its end copies all of it.
    let tail = '';
    const reference = new RegExp(STYLE_REFERENCE);
    for (let i = 0; i < value.length;) {
        if (part < parts.length && parts[part][0] <= start + i) {
            const after = parts[part++][1] - start;
            if (quote !== '' || comment || closers.length > 0 || after > value.length)
                return undefined;
            out += ' '.repeat(owed) + blank(value.slice(i, after));
            owed = 0;
            i = after;
            tail = '';
            continue;
        }
        let char = value[i];
        let length = 1;
        if (char === '&') {
            reference.lastIndex = i;
            const m = reference.exec(value);
            if (m !== null) {
                if (m[5] !== undefined)
                    return undefined;
                const code = m[1] ?? m[2] ? Number.parseInt(m[1] ?? m[2], m[1] !== undefined ? 16 : 10) : -1;
                char = code < 0 ? NAMED[m[3] ?? m[4]] : code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code);
                // A line end written as a reference would move every line below it.
                if (char === '\n' || char === '\r')
                    char = ' ';
                length = m[0].length;
            }
        }
        const spare = length - char.length;
        const newline = char === '\n' || char === '\r' || char === '\f';
        let before = 0;
        let after = 0;
        let opened = false;
        if (newline) {
            if (quote !== '' && value[i - 1] !== '\\')
                return undefined;
            out += ' '.repeat(owed);
            owed = 0;
        }
        if (comment) {
            if (char === '/' && tail.endsWith('*'))
                comment = false;
            owed += spare;
        }
        else if (quote !== '') {
            if (char === quote) {
                quote = '';
                after = spare;
            }
            else
                owed += spare;
            if (char === '\\') {
                const escaped = value[i + length];
                if (escaped === undefined)
                    return undefined;
                char += escaped;
                length += 1;
            }
        }
        else if (char === '"' || char === "'") {
            quote = char;
            before = spare;
        }
        else {
            owed += spare;
            if (char === '*' && tail.endsWith('/')) {
                // Between the parentheses of `url(…)` it is a part of the address.
                if (address)
                    return undefined;
                comment = true;
                // The `/` of `/*/` does not close it.
                opened = true;
            }
            else if (char === '(' || (char === '[' && !address)) {
                address = char === '(' && tail.toLowerCase() === 'url';
                closers.push(char === '(' ? ')' : ']');
            }
            else if (char === ')' || (char === ']' && !address)) {
                if (closers.pop() !== char)
                    return undefined;
                address = false;
            }
            else if ((char === '/' && !address && tail.endsWith('*')) || char === '{' || char === '}' || (char === '@' && !address) || char === '\\')
                return undefined;
        }
        out += ' '.repeat(before) + char + ' '.repeat(after);
        tail = opened ? '' : (tail + char).slice(-3);
        i += length;
    }
    return quote === '' && !comment && closers.length === 0 ? out + ' '.repeat(owed) : undefined;
}
const LOADS_IN_STYLE = /(?:url|src|image-set)\(/i;
/** All `style` attributes of a page in one view, each value in a rule of its own at its own place; undefined when none of them loads anything. */
function styleAttributesView(content, styles, blanked) {
    const parts = [];
    let done = 0;
    let loads = false;
    /** Writes `text` over the blank at `at`. */
    const put = (at, text, length = text.length) => {
        parts.push(blanked.slice(done, at), text);
        done = at + length;
    };
    const lineEnd = (at) => content[at] === '\n' || content[at] === '\r';
    for (const style of styles) {
        const { start, end } = style;
        const text = styleText(content, style);
        if (text === undefined)
            continue;
        loads ||= LOADS_IN_STYLE.test(text);
        // The tag before a value always holds `style=`, so two places that end no line stand there.
        let second = start - 1;
        while (lineEnd(second))
            second--;
        let first = second - 1;
        while (lineEnd(first))
            first--;
        put(first, 'a');
        put(second, '{');
        put(start, text);
        // The `>` of the tag stands after every value, so there is a place for the closing brace.
        let close = end;
        while (lineEnd(close))
            close++;
        put(close, '}');
    }
    return loads ? parts.join('') + blanked.slice(done) : undefined;
}
/** One view for each script a page runs from its own text and each of its styles, in order, and one for its `style` attributes. */
function pageViews(filePath, content) {
    const { elements, styles } = readPage(content);
    const views = [];
    let blanked;
    for (const element of elements) {
        if (element.mixed)
            continue;
        let language;
        if (element.name === 'script') {
            // A script the page ends in never runs.
            if (element.inert || !element.closed || !runsInline(element))
                continue;
            language = 'javascript';
        }
        else if (element.name === 'style') {
            const type = element.attributes.get('type');
            if (element.namespace === 'math' || !['', 'text/css'].includes(type?.toLowerCase() ?? ''))
                continue;
            language = 'css';
        }
        else
            continue;
        let { contentStart, contentEnd } = element;
        if (element.namespace !== 'html') {
            const text = foreignText(content.slice(contentStart, contentEnd));
            if (text === undefined)
                continue;
            [contentStart, contentEnd] = [contentStart + text[0], contentStart + text[1]];
        }
        const body = content.slice(contentStart, contentEnd);
        if (body.trim() === '')
            continue;
        blanked ??= blank(content);
        views.push({ language, parsePath: `${filePath}.${language === 'css' ? 'css' : 'js'}`, content: written(blanked, contentStart, body) });
    }
    if (styles.length > 0) {
        const view = styleAttributesView(content, styles, (blanked ??= blank(content)));
        if (view !== undefined)
            views.push({ language: 'css', parsePath: `${filePath}.css`, content: view });
    }
    return views;
}
/** The views of the pieces of a component or a page that Runes can read. Of a component: the script view `sfcScriptView` gives, when there is one, then one for each `<style>` element in order. Of a page: see `pageViews`. Empty for any other file. */
export function embeddedViews(filePath, content) {
    const extension = path.posix.extname(filePath).toLowerCase();
    if (PAGE_EXTENSIONS.has(extension))
        return pageViews(filePath, content);
    if (!SFC_EXTENSIONS.has(extension))
        return [];
    const script = sfcScriptView(filePath, content);
    return [...(script === null ? [] : [script]), ...styleViews(filePath, content, extension === '.svelte')];
}
/**
 * Vue and Svelte single-file components carry their imports in `<script>` blocks
 * (`<script>`, `<script setup lang="ts">`, `<script context="module">`). No shipped
 * grammar parses a whole component, so the relation pass parses a VIEW of it: every
 * byte outside a script body becomes a space (line ends are kept, a lone CR as
 * well as an LF, so every line number is the component's own), and the view is parsed with the TS, TSX or JS
 * grammar the blocks' `lang` names (`ts`/`typescript` → TS, `tsx` → TSX, otherwise
 * JS). Returns null for any other file, or a component with no script block outside
 * its HTML comments. A script element with a `src` and no body stands for the file it
 * names, as an import written over its own tag.
 */
export function sfcScriptView(filePath, content) {
    if (!SFC_EXTENSIONS.has(path.posix.extname(filePath).toLowerCase()))
        return null;
    const elements = scriptElements(content, path.posix.extname(filePath).toLowerCase() === '.svelte');
    if (elements.length === 0)
        return null;
    let language = 'javascript';
    for (const element of elements) {
        const lang = /\blang\s*=\s*["']?([\w-]+)/i.exec(element.attributes)?.[1]?.toLowerCase();
        if (lang === 'tsx')
            language = 'tsx';
        else if ((lang === 'ts' || lang === 'typescript') && language !== 'tsx')
            language = 'typescript';
    }
    let view = '';
    let cursor = 0;
    const blanked = blank(content);
    for (const element of elements) {
        const injected = srcImport(element, content);
        const head = injected === undefined
            ? blanked.slice(cursor, element.contentStart)
            : blanked.slice(cursor, element.startIndex) + injected + blanked.slice(element.startIndex + injected.length, element.contentStart);
        view += head + content.slice(element.contentStart, element.contentEnd);
        cursor = element.contentEnd;
    }
    view += blanked.slice(cursor);
    const ext = language === 'typescript' ? '.ts' : language === 'tsx' ? '.tsx' : '.js';
    return { language, parsePath: filePath + ext, content: view };
}
