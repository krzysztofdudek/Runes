const ESCAPES = { 0: '\0', t: '\t', n: '\n', r: '\r', '"': '"', "'": "'", '\\': '\\' };
const WORD = /[\p{L}\p{M}\p{N}_$]+/uy;
/** What follows the escape at the end of a line that goes on in the next. */
const JOINED = /[ \t]*(?:\r\n|\r|\n)/y;
const DIRECTIVE = /#(?:if|elseif|else|endif)\b[^\r\n]*/y;
/** What the sticky `re` matches at `at`. */
function match(re, text, at) {
    re.lastIndex = at;
    return re.exec(text)?.[0];
}
/** The punctuation, words and strings of `text`, comments and regular expressions of the `#/…/#` form left out, a line of `#if`, `#elseif`, `#else` or `#endif` given as a `break`. */
function tokens(text) {
    const out = [];
    let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    let line = 1;
    let lineStart = at;
    // Moves to `to`, counting the lines passed: LF, CRLF and a lone CR each end one.
    const skip = (to) => {
        for (; at < to; at++) {
            const c = text[at];
            if (c === '\n' || (c === '\r' && text[at + 1] !== '\n')) {
                line++;
                lineStart = at + 1;
            }
        }
    };
    const push = (kind, value, end) => {
        out.push({ kind, text: value, line, column: at - lineStart + 1 });
        skip(end);
    };
    while (at < text.length) {
        const c = text[at];
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r')
            skip(at + 1);
        else if (c === '/' && text[at + 1] === '/') {
            let end = at;
            while (end < text.length && text[end] !== '\n' && text[end] !== '\r')
                end++;
            skip(end);
        }
        else if (c === '/' && text[at + 1] === '*') {
            let depth = 0;
            let end = at;
            do {
                if (text.startsWith('/*', end)) {
                    depth++;
                    end += 2;
                }
                else if (text.startsWith('*/', end)) {
                    depth--;
                    end += 2;
                }
                else
                    end++;
            } while (depth > 0 && end < text.length);
            skip(end);
        }
        else if (c === '"' || c === '#') {
            let hashes = 0;
            while (text[at + hashes] === '#')
                hashes++;
            const opener = text[at + hashes];
            if (opener === '"') {
                const s = readString(text, at + hashes, hashes);
                push('string', s.value, s.end);
            }
            else if (hashes > 0 && opener === '/') {
                const close = text.indexOf(`/${'#'.repeat(hashes)}`, at + hashes + 1);
                skip(close === -1 ? text.length : close + hashes + 1);
            }
            else {
                const directive = match(DIRECTIVE, text, at);
                if (directive !== undefined)
                    push('break', '', at + directive.length);
                else
                    push('punct', '#', at + Math.max(hashes, 1));
            }
        }
        else if (c === '`')
            skip(at + 1);
        else {
            const word = match(WORD, text, at);
            if (word !== undefined)
                push('word', word, at + word.length);
            else
                push('punct', c, at + 1);
        }
    }
    return out;
}
/** The string that opens at `quote` behind `hashes` number signs: its value, undefined with an interpolation, and the position after it. A string nobody closed ends with its line, a multiline one with the text. */
function readString(text, quote, hashes) {
    const multiline = text.startsWith('"""', quote);
    const close = `${multiline ? '"""' : '"'}${'#'.repeat(hashes)}`;
    const escape = `\\${'#'.repeat(hashes)}`;
    let at = quote + (multiline ? 3 : 1);
    let value = '';
    let plain = true;
    const breaks = [];
    while (at < text.length) {
        if (text.startsWith(close, at)) {
            at += close.length;
            return { value: plain ? (multiline ? unindented(value, breaks) : value) : undefined, end: at };
        }
        if (text[at] === '\n' || text[at] === '\r') {
            if (!multiline)
                break;
            breaks.push({ at: value.length, joined: false });
            at += text.startsWith('\r\n', at) ? 2 : 1;
            continue;
        }
        if (!text.startsWith(escape, at)) {
            value += text[at];
            at++;
            continue;
        }
        at += escape.length;
        const joined = multiline ? match(JOINED, text, at) : undefined;
        if (joined !== undefined) {
            breaks.push({ at: value.length, joined: true });
            at += joined.length;
            continue;
        }
        const c = text[at] ?? '';
        if (c === '(') {
            plain = false;
            at = afterInterpolation(text, at);
        }
        else if (c === 'u' && text[at + 1] === '{') {
            // A scalar has at most eight digits, so a brace nobody closed is not searched to the end of the text.
            const scalar = /^\{([0-9a-fA-F]{1,8})\}/.exec(text.slice(at + 1, at + 11));
            const point = scalar === null ? NaN : parseInt(scalar[1], 16);
            if (point <= 0x10ffff) {
                value += String.fromCodePoint(point);
                at += 1 + scalar[0].length;
            }
            else
                plain = false;
        }
        else {
            value += ESCAPES[c] ?? c;
            at++;
        }
    }
    return { value: undefined, end: at };
}
/** The position after the `)` that closes the interpolation opening at `open`. Strings in it are passed over with their own brackets, on a stack, however deep. */
function afterInterpolation(text, open) {
    const stack = [];
    let at = open;
    while (at < text.length) {
        const top = stack[stack.length - 1];
        if (top !== undefined && top !== '(') {
            if (text.startsWith(top.close, at)) {
                stack.pop();
                at += top.close.length;
            }
            else if (text.startsWith(top.escape, at)) {
                at += top.escape.length;
                if (text[at] === '(') {
                    stack.push('(');
                    at++;
                }
                else
                    at++;
            }
            else
                at++;
            continue;
        }
        const c = text[at];
        if (c === '(')
            stack.push('(');
        else if (c === ')') {
            stack.pop();
            if (stack.length === 0)
                return at + 1;
        }
        else if (c === '"' || c === '#') {
            let hashes = 0;
            while (text[at + hashes] === '#')
                hashes++;
            if (text[at + hashes] === '"') {
                const quotes = text.startsWith('"""', at + hashes) ? '"""' : '"';
                stack.push({ close: quotes + '#'.repeat(hashes), escape: `\\${'#'.repeat(hashes)}` });
                at += hashes + quotes.length;
            }
            else
                at += Math.max(hashes, 1);
            continue;
        }
        at++;
    }
    return at;
}
/** The value of a multiline string: the lines between the quotes, without the indentation of the closing ones. */
function unindented(value, breaks) {
    const last = breaks[breaks.length - 1];
    if (last === undefined)
        return value;
    const indent = value.length - last.at;
    let out = '';
    for (let i = 1; i < breaks.length; i++) {
        out += value.slice(breaks[i - 1].at, breaks[i].at).slice(indent);
        if (i < breaks.length - 1 && !breaks[i].joined)
            out += '\n';
    }
    return out;
}
const KINDS = { target: 'target', executableTarget: 'executableTarget', testTarget: 'testTarget', macro: 'macro', plugin: 'plugin', systemLibrary: 'systemLibrary' };
const TARGET_LABELS = new Set(['name', 'dependencies', 'path', 'exclude', 'sources', 'resources', 'publicHeadersPath', 'packageAccess', 'cSettings', 'cxxSettings', 'swiftSettings', 'linkerSettings', 'plugins', 'capability', 'pkgConfig', 'providers']);
/** Labels of what is written like a target and is not one: a target or a plugin named as a dependency, a plugin product. */
const NOT_A_TARGET = new Set(['condition', 'package', 'targets']);
const argument = (label) => ({ label, items: 0, string: undefined, list: false, strings: [], other: false });
const CLOSERS = { '(': ')', '[': ']', '{': '}' };
/** The module's name: each character no identifier may hold is turned into `_`, a digit at its start too. */
function moduleName(name) {
    return name.replace(/[^\p{L}\p{M}\p{N}_]/gu, '_').replace(/^\p{N}/u, '_');
}
function endElement(frame) {
    const { element, into } = frame;
    if (element === undefined || into === undefined)
        return;
    if (element.items === 1 && element.string !== undefined)
        into.strings.push(element.string);
    else if (element.items > 0)
        into.other = true;
    element.items = 0;
    element.string = undefined;
}
/** What the call that closed in `frame` states, added to `out`. */
function stated(out, frame) {
    const call = frame.call;
    const { line, column, args } = call;
    const by = new Map(args.map((a) => [a.label, a]));
    const written = (label) => {
        const a = by.get(label);
        return a === undefined ? undefined : a.items === 1 && a.string !== undefined ? a.string : null;
    };
    const tell = (what) => {
        out.unreadable.push({ line, column, what });
    };
    if (call.word === 'package') {
        const path = written('path');
        if (path !== undefined)
            out.packages.push({ path, line });
        if (path === null)
            tell('the path of a local package is no plain string');
        return;
    }
    if (frame.nested || args.some((a) => a.label !== undefined && NOT_A_TARGET.has(a.label)))
        return;
    const name = written('name') ?? undefined;
    const path = written('path');
    const headers = written('publicHeadersPath');
    const helper = args.some((a) => a.label === undefined || !TARGET_LABELS.has(a.label));
    const known = !helper && name !== undefined && path !== null;
    const exclude = by.get('exclude');
    const sources = by.get('sources');
    out.targets.push({
        kind: KINDS[call.word],
        ...(name === undefined ? {} : { name, module: moduleName(name) }),
        ...(path === undefined ? {} : { path }),
        exclude: exclude?.strings ?? [],
        ...(sources === undefined ? {} : { sources: sources.strings }),
        ...(headers === undefined ? {} : { publicHeadersPath: headers }),
        known,
        bare: known && args.length === 1,
        line,
    });
    const loose = (a) => a !== undefined && (a.other || a.items !== 1 || !a.list);
    if (!known)
        tell(helper ? 'a target is declared by a helper of the manifest\'s own' : 'the name or the path of a target is no plain string');
    else if (loose(exclude) || loose(sources))
        tell('exclude: or sources: of a target holds something that is no plain string');
}
/** The targets and local packages written in `text`, the text of a `Package.swift`. */
export function parseSwiftManifest(text) {
    const out = { targets: [], packages: [], unreadable: [] };
    const all = tokens(text);
    const stack = [{ close: '', nested: false, fresh: true }];
    const item = (frame, string, list) => {
        if (frame.arg !== undefined) {
            frame.arg.items++;
            frame.arg.string = string;
            frame.arg.list = list;
        }
        if (frame.element !== undefined) {
            frame.element.items++;
            frame.element.string = string;
        }
    };
    const pop = () => {
        const frame = stack.pop();
        endElement(frame);
        if (frame.call !== undefined)
            stated(out, frame);
    };
    // How many brackets of each closer are open, so that a closer with none is passed over at once.
    const open = { ')': 0, ']': 0, '}': 0 };
    for (let i = 0; i < all.length; i++) {
        const token = all[i];
        const top = stack[stack.length - 1];
        const t = token.text;
        if (token.kind === 'break') {
            if (top.close === ']')
                endElement(top);
            continue;
        }
        const punct = token.kind === 'punct' ? t : '';
        if (punct === ',') {
            endElement(top);
            top.fresh = true;
            top.label = undefined;
            top.arg = undefined;
            continue;
        }
        if (punct !== '' && Object.hasOwn(open, punct)) {
            if (open[punct] === 0)
                continue;
            for (;;) {
                const { close } = stack[stack.length - 1];
                pop();
                open[close]--;
                if (close === punct)
                    break;
            }
            continue;
        }
        if (top.fresh) {
            top.fresh = false;
            const labelled = token.kind === 'word' && all[i + 1]?.text === ':';
            if (labelled)
                top.label = t;
            if (top.call !== undefined) {
                top.arg = argument(top.label);
                top.call.args.push(top.arg);
            }
            if (labelled) {
                i++;
                continue;
            }
        }
        if (token.kind === 'string') {
            item(top, t, false);
            continue;
        }
        if (punct !== '' && Object.hasOwn(CLOSERS, punct)) {
            const before = all[i - 1];
            const word = before?.kind === 'word' ? before.text : '';
            const isCall = punct === '(' && all[i - 2]?.text === '.' && (Object.hasOwn(KINDS, word) || word === 'package');
            const isList = punct === '[';
            item(top, undefined, isList);
            const { label } = top;
            const into = top.into ?? (label === 'exclude' || label === 'sources' ? top.arg : undefined);
            const frame = { close: CLOSERS[punct], nested: top.nested || label === 'dependencies' || label === 'plugins', fresh: true };
            if (isCall) {
                frame.call = { word, line: all[i - 2].line, column: all[i - 2].column, args: [] };
            }
            else if (into !== undefined) {
                frame.into = into;
                if (isList)
                    frame.element = { items: 0, string: undefined };
            }
            open[frame.close]++;
            stack.push(frame);
            continue;
        }
        item(top, undefined, false);
    }
    while (stack.length > 1)
        pop();
    // A call is stated when it closes, so one inside another comes first; the text's order is what is told.
    out.targets.sort((a, b) => a.line - b.line);
    out.packages.sort((a, b) => a.line - b.line);
    out.unreadable.sort((a, b) => a.line - b.line || a.column - b.column);
    return out;
}
