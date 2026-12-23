// What the readers and resolvers of CSS, SCSS and Less share: the parts that work on text and on answers alone.
const NEWLINE = new Set(['\n', '\r', '\f']);
export const SPACE = new Set([' ', '\t', '\n', '\r', '\f']);
const HEX = /[0-9a-fA-F]/;
/** A run of characters that stand for themselves, in a string and in an unquoted url() (CSS Syntax, "consume a url token"). An embedded image is one run of a megabyte. */
const PLAIN_IN_STRING = /[^"'\\\n\r\f]+/y;
const PLAIN_IN_URL = /[^"'()\\/\x00-\x20\x7f]+/y;
/** What may follow the string of a url(): comments and url modifiers, `integrity("…")`. Each branch starts with another character and takes all it can, so the match is linear. */
export const AFTER_STRING = /^(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/|[-\w]+(?![-\w])(?:\([^()]*\))?)*$/;
/** The escape whose backslash stands before `at`: what it reads as, and where it ends. */
export function escapeAt(text, at) {
    let end = at;
    while (end < at + 6 && HEX.test(text[end] ?? ''))
        end++;
    if (end === at) {
        const char = String.fromCodePoint(text.codePointAt(at));
        return [char, at + char.length];
    }
    const point = Number.parseInt(text.slice(at, end), 16);
    const char = point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff) ? '\ufffd' : String.fromCodePoint(point);
    if (text[end] === '\r' && text[end + 1] === '\n')
        return [char, end + 2];
    return [char, SPACE.has(text[end] ?? '') ? end + 1 : end];
}
/** The end of the run of `plain` characters at `at`; `at` when there is none. */
function runEnd(plain, text, at) {
    plain.lastIndex = at;
    return plain.test(text) ? plain.lastIndex : at;
}
/** The string that opens at the start of `text`: its value and the place behind its closing quote; undefined when it has none on its line. */
export function stringAtStart(text) {
    const quote = text[0];
    const out = [];
    let i = 1;
    while (i < text.length) {
        const run = runEnd(PLAIN_IN_STRING, text, i);
        if (run > i) {
            out.push(text.slice(i, run));
            i = run;
            continue;
        }
        const char = text[i];
        if (char === quote)
            return [out.join(''), i + 1];
        if (NEWLINE.has(char))
            return undefined;
        if (char !== '\\') {
            out.push(char);
            i++;
        }
        else if (i + 1 === text.length) {
            return undefined;
        }
        else if (NEWLINE.has(text[i + 1])) {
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
export function unquoted(body) {
    const out = [];
    let i = 0;
    while (i < body.length) {
        const run = runEnd(PLAIN_IN_URL, body, i);
        if (run > i) {
            out.push(body.slice(i, run));
            i = run;
            continue;
        }
        if (body[i] === '/' && body[i + 1] !== '*') {
            out.push('/');
            i++;
            continue;
        }
        if (SPACE.has(body[i])) {
            while (SPACE.has(body[i] ?? ''))
                i++;
            return i === body.length ? out.join('') : undefined;
        }
        if (body[i] !== '\\' || i + 1 === body.length || NEWLINE.has(body[i + 1]))
            return undefined;
        const [value, end] = escapeAt(body, i + 1);
        out.push(value);
        i = end;
    }
    return out.join('');
}
/** Whether a tool puts the value of a name of `@value` into `text`: it replaces a whole word wherever one stands, in a string and in a `url()` too. */
export const valueNamed = (names, text) => names.size > 0 && (text.match(/\$?[\w-]+/g) ?? []).some((word) => names.has(word));
export const isQuoted = (text) => text[0] === '"' || text[0] === "'";
/** Where the character `offset` of `text` stands, `text` being the source from `start` on. */
export function placeIn(start, text, offset) {
    const lines = text.slice(0, offset).split('\n');
    const { row, column } = start.startPosition;
    const point = { row: row + lines.length - 1, column: (lines.length === 1 ? column : 0) + lines[lines.length - 1].length };
    return { startIndex: start.startIndex + offset, startPosition: point };
}
const UNFOLLOWED = { miss: 'unfollowed' };
const OUTSIDE = { miss: 'outside' };
/** One answer from every reading that finds something: the file they agree on, or all their files. A reading that leaves the repository, or finds a file Runes cannot see, may lead anywhere. */
export function agreed(readings) {
    const found = readings.filter((reading) => reading !== undefined);
    if (found.length > 0 && found.every((reading) => 'miss' in reading && reading.miss === 'outside'))
        return OUTSIDE;
    const files = new Set();
    for (const reading of found) {
        if ('file' in reading)
            files.add(reading.file);
        else if (typeof reading.miss === 'string')
            return UNFOLLOWED;
        else
            for (const file of reading.miss.split)
                files.add(file);
    }
    if (files.size > 1)
        return { miss: { split: [...files].sort() } };
    for (const file of files)
        return { file };
    return undefined;
}
