import { SPACE, stringAtStart } from './css-less-shared.mjs';
/**
 * The tokens of an at-rule from `at` to its `;`, comments left out; undefined when a `;` is missing, which Less refuses, or a block follows. The grammar gives a tree of errors for a list of names without parentheses, so the text is read. Each scan stops at the next `@value`, so all of them together read the file once.
 */
export function tokensFrom(text, at) {
    const tokens = [];
    let depth = 0;
    let i = at;
    while (i < text.length) {
        const char = text[i];
        if (SPACE.has(char))
            i++;
        else if (char === '/' && (text[i + 1] === '*' || text[i + 1] === '/')) {
            const close = text[i + 1] === '*' ? text.indexOf('*/', i + 2) : text.indexOf('\n', i + 2);
            i = close === -1 ? text.length : close + (text[i + 1] === '*' ? 2 : 1);
        }
        else if (char === '"' || char === "'") {
            const read = stringAtStart(text.slice(i));
            if (read === undefined)
                return undefined;
            tokens.push([text.slice(i, i + read[1]), i]);
            i += read[1];
        }
        else if (char === ';' && depth === 0)
            return tokens;
        else if (char === '{' || char === '}' || text.startsWith('@value', i))
            return undefined;
        else if (char === '(' || char === ')' || char === ',' || char === ';') {
            depth += char === '(' ? 1 : char === ')' ? -1 : 0;
            tokens.push([char, i++]);
        }
        else {
            let end = i + 1;
            while (end < text.length && !SPACE.has(text[end]) && !'"\'(),;{}'.includes(text[end]) && !(text[end] === '/' && text[end + 1] === '*'))
                end++;
            tokens.push([text.slice(i, end), i]);
            i = end;
        }
    }
    return undefined;
}
/** The rules that write `@value`; the grammar reads them as either kind. */
export const isValueRule = (node) => (node.type === 'at_rule' || node.type === 'postcss_statement') && node.firstChild?.text === '@value';
/** Every name `@value` gives in a sheet: those it takes from another file, or the one it defines. */
export function lessValueNames(file) {
    const names = new Set();
    if (!file.content.includes('@value'))
        return names;
    for (const rule of file.tree.rootNode.descendantsOfType(['at_rule', 'postcss_statement'])) {
        if (!isValueRule(rule))
            continue;
        const tokens = tokensFrom(file.content, rule.startIndex + '@value'.length);
        if (tokens === undefined)
            continue;
        if (tokens.length >= 3 && tokens[tokens.length - 2][0] === 'from') {
            let last;
            for (const [token] of [...tokens.slice(0, -2), [',']]) {
                if (token === ',') {
                    if (last !== undefined)
                        names.add(last);
                    last = undefined;
                }
                else if (token !== '(' && token !== ')')
                    last = token;
            }
        }
        else {
            const name = /^[-\w\u0080-\uffff]+/.exec(tokens[0]?.[0] ?? '')?.[0];
            if (name !== undefined)
                names.add(name);
        }
    }
    return names;
}
