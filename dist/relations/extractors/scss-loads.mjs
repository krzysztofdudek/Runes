import { cssAddress } from './css-text.mjs';
import { lineReader } from './lines.mjs';
import { single } from './types.mjs';
const COMMENTS = new Set(['block_comment', 'inline_comment']);
/** What may stand after an address of `@import` before the item ends. Anything else makes the item plain CSS, also what the grammar puts outside the statement. */
const BEFORE_ITEM_END = /(?:\s+|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*)*/y;
const code = (node) => node.children.filter((child) => !COMMENTS.has(child.type));
const childOf = (node, type) => node.children.find((child) => child.type === type);
/** Sass reads `_` and `-` in the name of a mixin or a function as one character. */
const memberName = (name) => name.replace(/_/g, '-');
/** The items between the commas. */
function items(nodes) {
    const out = [[]];
    for (const node of nodes) {
        if (node.type === ',')
            out.push([]);
        else
            out[out.length - 1].push(node);
    }
    return out.filter((item) => item.length > 0);
}
/** What Sass itself loads. */
export function scssLoadUses(file) {
    const { content } = file;
    const lineOf = lineReader(content);
    const uses = [];
    const add = (address, callForm) => {
        if (address.specifier === '')
            return;
        uses.push(single({ kind: 'path', specifier: address.specifier, callForm: address.computed ? 'computed' : callForm }, 'import', lineOf(address)));
    };
    const endsItem = (node) => {
        BEFORE_ITEM_END.lastIndex = node.endIndex;
        BEFORE_ITEM_END.test(content);
        const next = content[BEFORE_ITEM_END.lastIndex];
        return next === undefined || next === ',' || next === ';' || next === '}';
    };
    const importItems = (statement) => {
        const [keyword, ...rest] = code(statement);
        if (keyword?.text !== '@import')
            return;
        for (const item of items(rest.filter((node) => node.type !== ';'))) {
            const [string] = item;
            if (item.length !== 1 || string.type !== 'string' || !endsItem(string))
                continue;
            const address = cssAddress(string, 'scss');
            if (address === undefined)
                continue;
            const { specifier } = address;
            if ((specifier.length > 4 && specifier.endsWith('.css')) || /^(?:https?:)?\/\//.test(specifier))
                continue;
            add({ ...address, computed: address.computed || specifier.includes('#{') }, 'sass-import');
        }
    };
    // The names `sass:meta` has in this file (`''` after `as *`), and the mixins and functions the file declares itself.
    const meta = new Set();
    const own = new Set();
    const calls = [];
    const found = file.tree.rootNode.descendantsOfType(['use_statement', 'forward_statement', 'query_statement', 'include_statement', 'call_expression', 'mixin_definition', 'function_definition']);
    for (const node of found) {
        if (node === null)
            continue;
        if (node.type === 'query_statement')
            importItems(node);
        else if (node.type === 'include_statement' || node.type === 'call_expression')
            calls.push(node);
        else if (node.type === 'mixin_definition' || node.type === 'function_definition') {
            const name = childOf(node, 'function_name');
            if (name !== undefined)
                own.add(memberName(name.text));
        }
        else {
            const parts = code(node);
            const string = parts[1];
            if (string?.type !== 'string')
                continue;
            const address = cssAddress(string, 'scss');
            if (address === undefined)
                continue;
            add(address, 'sass-use');
            if (node.type !== 'use_statement' || address.specifier !== 'sass:meta')
                continue;
            if (parts[2]?.type !== 'as')
                meta.add('meta');
            else if (parts[3]?.type === '*')
                meta.add('');
            else if (parts[3]?.type === 'module_name')
                meta.add(parts[3].text);
        }
    }
    const argumentAddress = (args) => {
        const given = items(code(args).filter((node) => node.type !== '(' && node.type !== ')'));
        const nameOf = (item) => (item[0].type === 'named_argument' ? childOf(item[0], 'variable_name')?.text : undefined);
        const named = given.find((item) => nameOf(item) === '$url');
        let value;
        if (named !== undefined) {
            const parts = code(named[0]);
            value = parts.slice(parts.findIndex((node) => node.type === ':') + 1);
        }
        else if (given[0] !== undefined && given[0][0].type !== 'named_argument') {
            value = given[0];
        }
        else {
            // `$args...` may hold the address.
            value = given.find((item) => item.some((node) => childOf(node, 'spread') !== undefined));
        }
        const first = value?.[0];
        if (first === undefined)
            return undefined;
        if (value.length === 1 && first.type === 'string')
            return cssAddress(first, 'scss');
        return { specifier: content.slice(first.startIndex, value[value.length - 1].endIndex), computed: true, startIndex: first.startIndex, startPosition: first.startPosition };
    };
    for (const node of calls) {
        const name = memberName(childOf(node, 'function_name')?.text ?? '');
        if (name !== (node.type === 'include_statement' ? 'load-css' : 'load'))
            continue;
        const module = childOf(node, 'module_name')?.text;
        if (!meta.has(module ?? '') || (module === undefined && own.has(name)))
            continue;
        const args = childOf(node, 'arguments');
        const address = args === undefined ? undefined : argumentAddress(args);
        if (address !== undefined)
            add(address, 'sass-use');
    }
    return uses;
}
