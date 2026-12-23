import { AFTER_STRING, isQuoted, placeIn, SPACE, stringAtStart, unquoted } from './css-less-shared.mjs';
/** What a quoted `text` gives, and what stands behind the string. `node` holds it from `offset` on. */
function quotedIn(node, sass, text, offset) {
    // The quotes of `"a#{"b"}"` do not pair as in CSS, so the tree says where such a string ends.
    const string = !sass ? undefined : node.type === 'string' ? node : node.descendantsOfType('string')[0];
    if (string !== undefined && string.startIndex === node.startIndex + offset && string.descendantsOfType('interpolation').length > 0) {
        const end = string.endIndex - string.startIndex;
        return { specifier: text.slice(1, end - 1), computed: true, end };
    }
    const read = stringAtStart(text);
    return read === undefined ? undefined : { specifier: read[0], computed: false, end: read[1] };
}
/**
 * The address a `string` node or a `url()` holds, for both stylesheet grammars; a `url()` of a custom property is a `call_expression`. It is read from the source text, because a grammar cuts an address into pieces. undefined: there is no address, because the string is broken, or the `url()` holds a space, `var()` or a comment that CSS does not allow there. The argument of `src()` and a string of `image-set()` are `string` nodes, to be asked about by themselves.
 *
 * `language` is the sheet's: Sass evaluates what CSS reads as it stands.
 */
export function cssAddress(node, language) {
    const text = node.text;
    const sass = language === 'scss';
    if (isQuoted(text)) {
        const read = quotedIn(node, sass, text, 0);
        return read?.end === text.length ? { specifier: read.specifier, computed: read.computed, ...placeIn(node, text, 0) } : undefined;
    }
    if (!/^url\(/i.test(text) || !text.endsWith(')'))
        return undefined;
    let start = 4;
    while (SPACE.has(text[start] ?? ''))
        start++;
    const body = text.slice(start, -1);
    const place = placeIn(node, text, start);
    // Sass evaluates a url() it cannot read as CSS, but in a custom property only what stands in `#{}`.
    const evaluated = sass && node.type === 'url';
    const holds = (type) => node.namedChildren.some((child) => child.type === type);
    const written = { specifier: body.trimEnd(), computed: true, ...place };
    if (isQuoted(body)) {
        const read = quotedIn(node, sass, body, start);
        if (read === undefined)
            return undefined;
        const rest = body.slice(read.end);
        if (/var\(/i.test(rest))
            return undefined;
        if (AFTER_STRING.test(rest))
            return { specifier: read.specifier, computed: read.computed, ...place };
        return evaluated && (rest.includes('$') || holds('operator') || holds('interpolation')) ? written : undefined;
    }
    if (/var\(/i.test(body))
        return undefined;
    if (sass && node.descendantsOfType('interpolation').length > 0)
        return written;
    if (evaluated && (/(?:^|[^\\])\$/.test(body) || holds('call_expression')))
        return written;
    const specifier = unquoted(body);
    return specifier === undefined ? undefined : { specifier, computed: false, ...place };
}
