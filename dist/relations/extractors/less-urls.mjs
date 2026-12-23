import { valueNamed } from './css-less-shared.mjs';
import { lessAddress, lessUrlInString, lessUse } from './less-text.mjs';
import { lessValueNames } from './less-value.mjs';
import { lineReader } from './lines.mjs';
import { single } from './types.mjs';
/** The functions whose bare strings are addresses, their vendor prefix aside. */
const STRING_FUNCTIONS = new Set(['src', 'image-set']);
export function functionName(call) {
    const first = call.firstNamedChild;
    return first?.type === 'function_name' ? first.text.toLowerCase().replace(/^-\w+-/, '') : '';
}
/** Functions whose output is never a `url()`, whatever they are given. */
const NO_URL_FUNCTIONS = new Set(['isurl', 'isstring', 'iscolor', 'isnumber', 'iskeyword', 'ispixel', 'ispercentage', 'isem', 'isunit', 'isruleset', 'isdefined', 'length', 'get-unit', 'range', 'escape']);
/**
 * The arguments of a call that no tool can load, by where they start: Less drops them or turns them into text. `%()` and `replace()` write text only when their first argument is a quoted string without `~`, and it stays text only as the value of a property: from a variable or an argument, `e()` can make a `url()` of it again. `e()` of a `url()` writes `[object Object]`, while `e()` of a string writes the string.
 */
function unloaded(call, isPropertyValue) {
    const name = call.firstNamedChild?.text.toLowerCase() ?? '';
    const list = call.namedChildren.find((child) => child.type === 'arguments');
    if (list === undefined)
        return [];
    const args = list.namedChildren.filter((child) => !/comment$/.test(child.type));
    const at = (nodes) => nodes.map((node) => node.startIndex);
    if (NO_URL_FUNCTIONS.has(name))
        return at(args);
    if (name === 'e')
        return at(args.filter((arg) => arg.type === 'call_expression' && functionName(arg) === 'url'));
    // The pattern of replace() never reaches its output.
    const commas = list.children.filter((child) => child.type === ',').map((child) => child.startIndex);
    const pattern = name === 'replace' ? args.filter((arg) => commas.length > 0 && arg.startIndex > commas[0] && arg.startIndex < (commas[1] ?? Infinity)) : [];
    const [format] = args;
    const text = (name === '%' || name === 'replace') && format?.type === 'string_value' && !format.text.startsWith('~') && isPropertyValue;
    return at(text ? args.slice(1) : pattern);
}
/**
 * Every node of the tree in the order of the file, with whether it stands where Less holds a value: in a declaration (a property, a variable, a map, a detached ruleset), among the arguments of a mixin call or in the parameters of a mixin. A block starts anew. `visit` returns false to leave the children out.
 */
export function walkValues(root, visit) {
    const stack = [[root, false]];
    while (stack.length > 0) {
        const [node, inValue] = stack.pop();
        if (!visit(node, inValue))
            continue;
        const children = node.children;
        for (let i = children.length - 1; i >= 0; i--) {
            const child = children[i];
            const value = child.type !== 'block' && (inValue || node.type === 'declaration' || node.type === 'parameters' || (node.type === 'mixin_statement' && child.type === 'arguments'));
            stack.push([child, value]);
        }
    }
}
/** The strings that are addresses of `src()` or `image-set()`: its own arguments, not those of a function inside it, as `type()`. */
function addressStrings(call, name) {
    if (!STRING_FUNCTIONS.has(name))
        return [];
    const list = call.namedChildren.find((child) => child.type === 'arguments');
    if (list === undefined)
        return [];
    const parts = list.namedChildren.filter((child) => !/comment$/.test(child.type));
    if (name === 'image-set')
        return parts.filter((part) => part.type === 'string_value');
    // As in `@import`: one string, then modifiers, with no `var()` among them.
    const [string, ...modifiers] = parts;
    return string?.type !== 'string_value' || modifiers.some((child) => child.type === 'string_value' || /^var\(/i.test(child.text)) ? [] : [string];
}
/** A custom property is read where `var()` stands by a browser and where it is set by a bundler, so a relative address in it names no one file. The `initial-value` of `@property` is the same. */
const isCustom = (declaration) => /^(?:--|initial-value$)/i.test(declaration.firstNamedChild?.text ?? '');
const relative = (specifier) => !/^(?:[a-z][a-z0-9+.-]*:|[/~])/i.test(specifier);
/** The addresses in values. */
export function lessUrlUses(file) {
    const lineOf = lineReader(file.content);
    const out = [];
    const custom = [];
    const names = lessValueNames(file);
    const skipped = new Set();
    const add = (address, callForm, inCustom) => {
        if (address === undefined)
            return;
        const dep = lessUse(address, callForm, lineOf(address));
        if (dep === undefined)
            return;
        const [hint] = dep.candidates;
        // A tool puts the value of a name of `@value` in place of the name, so the address leads elsewhere.
        if (hint?.kind === 'path' && !address.computed && valueNamed(names, hint.specifier))
            return;
        out.push(inCustom && hint?.kind === 'path' && relative(hint.specifier) ? single({ kind: 'path', specifier: hint.specifier, callForm: 'computed' }, 'import', dep.line) : dep);
    };
    /** Where the calls start that are the value of a property, not of a variable and not inside another call. */
    const propertyCalls = new Set();
    walkValues(file.tree.rootNode, (node, inValue) => {
        if (node.type === 'declaration') {
            if (isCustom(node))
                custom.push(node.endIndex);
            if (!/^[@$]/.test(node.firstNamedChild?.text ?? ''))
                for (const child of node.children)
                    if (child.type === 'call_expression')
                        propertyCalls.add(child.startIndex);
        }
        if (!inValue || (node.type !== 'call_expression' && node.type !== 'string_value'))
            return true;
        while (custom.length > 0 && custom[custom.length - 1] <= node.startIndex)
            custom.pop();
        if (skipped.has(node.startIndex))
            return false;
        if (node.type === 'string_value') {
            add(lessUrlInString(node), 'url', custom.length > 0);
            return true;
        }
        for (const start of unloaded(node, propertyCalls.has(node.startIndex)))
            skipped.add(start);
        const name = functionName(node);
        const inCustom = custom.length > 0;
        if (name === 'url') {
            add(lessAddress(node), 'url', inCustom);
            // What a url() holds is its address alone, and reading inside it again would cost its length once more for each url() around it.
            return false;
        }
        // Less writes the string behind `~` without its quotes, so no tool takes it for an address here.
        for (const string of addressStrings(node, name)) {
            const address = lessAddress(string);
            if (address?.escaped === false)
                add(address, 'url-string', inCustom);
        }
        return true;
    });
    return out;
}
