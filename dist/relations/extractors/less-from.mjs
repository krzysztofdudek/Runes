import { placeIn, SPACE, stringAtStart } from './css-less-shared.mjs';
import { lessAddress, lessUse } from './less-text.mjs';
import { walkValues, functionName } from './less-urls.mjs';
import { lineReader } from './lines.mjs';
import { single } from './types.mjs';
/** What Less writes out as it is, so that a tool reads a variable: `@a`, `@@a`, `$a` and what starts with them. */
const VARIABLE = /^(?:@@?|\$)[\w-]/;
/** The nodes of a statement that say something: its comments and punctuation are left out. */
const partsOf = (node) => node.children.filter((child) => !/comment$|^[;:(){}]$/.test(child.type));
/** The parts between the commas. */
function segments(parts) {
    const out = [[]];
    for (const part of parts) {
        if (part.type === ',')
            out.push([]);
        else
            out[out.length - 1].push(part);
    }
    return out;
}
const isWord = (node, word) => node?.type === 'plain_value' && node.text === word;
/**
 * The tokens of an at-rule from `at` to its `;`, comments left out; undefined when a `;` is missing, which Less refuses, or a block follows. The grammar gives a tree of errors for a list of names without parentheses, so the text is read. Each scan stops at the next `@value`, so all of them together read the file once.
 */
function tokensFrom(text, at) {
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
/**
 * What CSS Modules and Tailwind write: `composes … from`, `@value … from`, `:import()`, `var(--x from …)`, `@reference`, `@config`.
 *
 * Less writes these out and the tools read its output, so a variable in the address is one Less works out, and a string behind `~` loses its quotes and names no file.
 */
export function lessFromUses(file) {
    if (!/from|@reference|@config|:import/i.test(file.content))
        return [];
    const root = file.tree.rootNode;
    const lineOf = lineReader(file.content);
    const out = [];
    // What a tool reads only at the top level of the sheet; one broken place may turn a whole sheet into one error.
    const top = new Set(root.children.flatMap((child) => (child.isError ? child.children : [child])).map((child) => child.startIndex));
    const strings = new Map();
    const values = [];
    const computed = (text, at, callForm) => {
        if (VARIABLE.test(text))
            out.push(single({ kind: 'path', specifier: text, callForm: 'computed' }, 'import', lineOf(at)));
    };
    const use = (string, callForm, at) => {
        const address = string?.type === 'string_value' ? lessAddress(string) : undefined;
        if (address === undefined || address.escaped)
            return;
        const dep = lessUse(address, callForm, lineOf(at ?? address));
        if (dep !== undefined)
            out.push(dep);
    };
    /** The address after a `from`: a string, or the variable Less puts there. */
    const written = (rest, callForm) => {
        const [first] = rest;
        if (first === undefined)
            return;
        if (rest.length === 1 && first.type === 'string_value')
            return use(first, callForm);
        computed(file.content.slice(first.startIndex, rest[rest.length - 1].endIndex), first, callForm);
    };
    const composes = (declaration) => {
        if (declaration.firstNamedChild?.text.toLowerCase() !== 'composes')
            return;
        const parts = partsOf(declaration).slice(1).filter((part) => part.type !== 'important' && part.type !== 'merge_identifier');
        for (const segment of segments(parts)) {
            // The first name may be `from` itself.
            const at = segment.findIndex((part, i) => i > 0 && isWord(part, 'from'));
            if (at > 0)
                written(segment.slice(at + 1), 'style-from');
        }
    };
    const variableFrom = (call) => {
        const args = call.namedChildren.find((child) => child.type === 'arguments');
        if (args === undefined)
            return;
        const [name, from, ...rest] = segments(partsOf(args))[0];
        if (name?.text.startsWith('--') && from !== undefined && from.text.toLowerCase() === 'from')
            written(rest, 'style-from');
    };
    const icss = (rule) => {
        const selectors = rule.firstNamedChild;
        const selector = selectors?.namedChildCount === 1 ? selectors.firstNamedChild : null;
        if (selector?.type !== 'pseudo_class_selector' || !/^:import\((?!\s)/.test(selector.text))
            return;
        const args = selector.namedChildren.find((child) => child.type === 'arguments');
        const parts = args === undefined ? [] : partsOf(args);
        if (parts.length === 1)
            written(parts, 'style-from');
    };
    /** `@reference` counts anywhere, `@config` at the top of the sheet alone, as Tailwind takes them; both need their `;`. */
    const tailwind = (rule, keyword) => {
        if (keyword === '@config' && !top.has(rule.startIndex))
            return;
        if (!rule.children.some((child) => child.type === ';' && !child.isMissing))
            return;
        const [string, ...after] = partsOf(rule).slice(1);
        if (keyword === '@config' ? after.length > 0 : after.some((part) => part.type === 'string_value' || part.type === 'block'))
            return;
        use(string, keyword === '@config' ? 'style-tool' : 'style-import');
    };
    walkValues(root, (node, inValue) => {
        switch (node.type) {
            case 'string_value':
                strings.set(node.startIndex, node);
                break;
            case 'declaration':
                composes(node);
                break;
            case 'rule_set':
                if (top.has(node.startIndex))
                    icss(node);
                break;
            case 'call_expression':
                if (inValue && functionName(node) === 'var')
                    variableFrom(node);
                break;
            case 'at_rule':
            case 'postcss_statement': {
                const keyword = node.firstChild?.text ?? '';
                if (keyword === '@value')
                    values.push(node);
                else if (keyword === '@reference' || keyword === '@config')
                    tailwind(node, keyword);
                break;
            }
        }
        return true;
    });
    // `@value a, b from "c"`: at least one name, `from`, and the address as the last token. A name taken from a `from v` is not followed.
    for (const rule of values) {
        const tokens = tokensFrom(file.content, rule.startIndex + '@value'.length);
        if (tokens === undefined || tokens.length < 3 || tokens[tokens.length - 2][0] !== 'from')
            continue;
        const [last, at] = tokens[tokens.length - 1];
        const string = strings.get(at);
        if (string !== undefined && string.text === last)
            use(string, 'style-from');
        else
            computed(last, placeIn(rule, file.content.slice(rule.startIndex, at), at - rule.startIndex), 'style-from');
    }
    return out.sort((a, b) => a.line - b.line);
}
