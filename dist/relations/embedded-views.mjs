import path from 'node:path';
const SFC_EXTENSIONS = new Set(['.vue', '.svelte']);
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
/** The `<script>` and `<style>` elements of a text, in its order. Of a component only; the reading of a page is not built yet. `svelte` reads `{…}` as a Svelte expression. */
export function findElements(content, kind, svelte = false) {
    return kind === 'component' ? componentElements(content, svelte) : [];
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
const STYLE_LANGUAGES = new Map([[undefined, 'css'], ['css', 'css'], ['postcss', 'css'], ['scss', 'scss']]);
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
/** The views of the pieces of a component Runes can read: the script view `sfcScriptView` gives, when there is one, then one for each `<style>` element in order. Empty for any other file. */
export function embeddedViews(filePath, content) {
    const extension = path.posix.extname(filePath).toLowerCase();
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
