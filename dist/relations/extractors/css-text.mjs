const NEWLINE = new Set(['\n', '\r', '\f']);
const SPACE = new Set([' ', '\t', '\n', '\r', '\f']);
const HEX = /[0-9a-fA-F]/;
/** What an unquoted url() may not hold unescaped (CSS Syntax, "consume a url token"). */
const NOT_IN_URL = /["'()\x00-\x08\x0b\x0e-\x1f\x7f]/;
/** The escape whose backslash stands before `at`: what it reads as, and where it ends. */
function escapeAt(text, at) {
    let end = at;
    while (end < at + 6 && HEX.test(text[end] ?? ''))
        end++;
    if (end === at) {
        const point = text.codePointAt(at);
        if (point === undefined)
            return ['', at];
        const char = String.fromCodePoint(point);
        return [char, at + char.length];
    }
    const point = Number.parseInt(text.slice(at, end), 16);
    const char = point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff) ? '\ufffd' : String.fromCodePoint(point);
    if (text[end] === '\r' && text[end + 1] === '\n')
        return [char, end + 2];
    return [char, SPACE.has(text[end] ?? '') ? end + 1 : end];
}
/** The string that opens at `start`: its value and the place behind its closing quote; undefined when it has none on its line. */
function stringAt(text, start) {
    const quote = text[start];
    const out = [];
    let i = start + 1;
    while (i < text.length) {
        const char = text[i];
        if (char === quote)
            return [out.join(''), i + 1];
        if (NEWLINE.has(char))
            return undefined;
        if (char !== '\\') {
            out.push(char);
            i++;
        }
        else if (NEWLINE.has(text[i + 1] ?? '')) {
            i += text[i + 1] === '\r' && text[i + 2] === '\n' ? 3 : 2;
        }
        else {
            const [value, end] = escapeAt(text, i + 1);
            out.push(value);
            i = end;
        }
    }
    return undefined;
}
function unquoted(body) {
    const out = [];
    let i = 0;
    while (i < body.length) {
        const char = body[i];
        if (SPACE.has(char)) {
            while (SPACE.has(body[i] ?? ''))
                i++;
            return i === body.length ? out.join('') : undefined;
        }
        if (NOT_IN_URL.test(char) || (char === '/' && body[i + 1] === '*'))
            return undefined;
        if (char !== '\\') {
            out.push(char);
            i++;
        }
        else {
            if (NEWLINE.has(body[i + 1] ?? ''))
                return undefined;
            const [value, end] = escapeAt(body, i + 1);
            out.push(value);
            i = end;
        }
    }
    return out.join('');
}
/**
 * The value of a `string` node or of a `url()` as CSS reads it, escapes included, for both stylesheet grammars. It is taken from the source text, because a grammar cuts an address into pieces. undefined: CSS reads no address there (a broken string, or a `url()` with a space, a comment or `var()` inside). What Sass interpolates is returned as written: whether an address is computed is the reader's question.
 */
export function cssText(node) {
    const text = node.text;
    if (text[0] === '"' || text[0] === "'") {
        const read = stringAt(text, 0);
        return read !== undefined && read[1] === text.length ? read[0] : undefined;
    }
    if (!/^url\(/i.test(text) || !text.endsWith(')'))
        return undefined;
    const body = text.slice(4, -1);
    let start = 0;
    while (SPACE.has(body[start] ?? ''))
        start++;
    if (body[start] !== '"' && body[start] !== "'")
        return unquoted(body.slice(start));
    const read = stringAt(body, start);
    if (read === undefined)
        return undefined;
    return /\/\*|var\(/i.test(body.slice(read[1])) ? undefined : read[0];
}
