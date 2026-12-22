import { cssDropped } from './css-dropped.mjs';
import { cssAddress } from './css-text.mjs';
import { lineReader } from './lines.mjs';
import { single } from './types.mjs';
/** The nodes of a statement that say something: its comments and the `;`, `:` and brackets are left out. */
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
 * What CSS Modules and Tailwind write: `composes … from`, `@value … from`, `:import()`, `var(--x from …)`, `@reference`, `@config` and `@plugin`. A form a tool refuses or reads another way gives nothing.
 *
 * `@value v: "a.css"` is a name for a later `from v` of the same file, as postcss-modules-values replaces it: the definition in force where the `from` stands counts. A name that is given anything but one string, or is taken from another file, names no address any more.
 */
export function cssFromUses(file) {
    const sass = file.language === 'scss';
    const root = file.tree.rootNode;
    const nodes = root.descendantsOfType(['at_rule', 'property_declaration', 'call_expression']);
    // What a tool reads only at the top level of the sheet. One broken place turns a whole Sass sheet into one error. The level is listed only where such a form stands, since a sheet of unclosed blocks has thousands of nodes there.
    const top = /:import\(|@config|@plugin/.test(file.content) ? root.children.flatMap((child) => (child.isError ? child.children : [child])) : [];
    const atTop = new Set(top.filter((child) => child.type === 'at_rule').map((child) => child.startIndex));
    const imports = top.filter((child) => child.type === 'rule_set');
    const lineOf = lineReader(file.content);
    let reader;
    const dropped = (node) => !sass && (reader ??= cssDropped(file))(node);
    const definitions = new Map();
    const out = [];
    const use = (address, callForm, at) => {
        if (address === undefined)
            return;
        const { specifier, computed } = address;
        if (!computed && (specifier === '' || specifier.startsWith('?') || /^data:/i.test(specifier)))
            return;
        out.push(single({ kind: 'path', specifier, callForm: computed ? 'computed' : callForm }, 'import', lineOf(at ?? address.at)));
    };
    const stringAddress = (node) => {
        if (node?.type !== 'string')
            return undefined;
        const read = cssAddress(node, file.language);
        return read === undefined ? undefined : { specifier: read.specifier, computed: read.computed, at: read };
    };
    /** What stands after a `from`. `named`: a name of `@value` may stand there. */
    const source = (from, rest, callForm, named) => {
        const [first] = rest;
        if (first === undefined)
            return;
        if (rest.length === 1 && first.type === 'string')
            return use(stringAddress(first), callForm);
        if (rest.length === 1 && first.type === 'plain_value') {
            if (named && first.text !== 'global')
                use(definitions.get(first.text), callForm, from);
            return;
        }
        const text = sass ? file.content.slice(first.startIndex, rest[rest.length - 1].endIndex) : '';
        if (/\$|#\{/.test(text))
            use({ specifier: text, computed: true, at: first }, callForm);
    };
    const value = (rule, parts) => {
        const from = parts[parts.length - 2];
        const last = parts[parts.length - 1];
        const gone = dropped(rule) || rule.children.some((child) => child.isMissing);
        if (parts.length >= 3 && isWord(from, 'from')) {
            if (!gone)
                source(from, [last], 'style-from', true);
            for (const segment of segments(parts.slice(0, -2))) {
                const name = segment[segment.length - 1];
                for (const word of name?.type === 'raw_group' ? segments(partsOf(name)).map((s) => s[s.length - 1]) : [name])
                    if (word !== undefined)
                        definitions.delete(word.text);
            }
            return;
        }
        const name = /^[-\w\u0080-\uffff]+/.exec(parts[0]?.text ?? '')?.[0];
        if (name === undefined)
            return;
        const address = !gone && parts.length === 2 && parts[0].text === name ? stringAddress(parts[1]) : undefined;
        if (address === undefined)
            definitions.delete(name);
        else
            definitions.set(name, address);
    };
    const atRule = (rule) => {
        const keyword = rule.firstChild?.text;
        if (keyword !== '@value' && keyword !== '@reference' && keyword !== '@config' && keyword !== '@plugin')
            return;
        const parts = partsOf(rule).slice(1);
        if (keyword === '@value')
            return value(rule, parts);
        if (dropped(rule) || rule.children.some((child) => child.isMissing))
            return;
        const [string, ...after] = parts;
        if (keyword === '@reference') {
            // A second string, or the next at-rule when the `;` is missing, is no condition of an import.
            if (after.some((part) => part.type === 'string' || part.type === 'raw_text' || part.type === 'declaration_block'))
                return;
            return use(stringAddress(string), 'style-import');
        }
        // Tailwind refuses both inside a block. Only `@plugin` takes a block of its own, with options.
        const options = keyword === '@plugin' && after.length === 1 && after[0].type === 'declaration_block';
        if (atTop.has(rule.startIndex) && (after.length === 0 || options))
            use(stringAddress(string), 'style-tool');
    };
    const composes = (declaration) => {
        if (declaration.firstChild?.text.toLowerCase() !== 'composes' || dropped(declaration))
            return;
        for (const segment of segments(partsOf(declaration).slice(1).filter((part) => part.type !== 'important'))) {
            const at = segment.findIndex((part) => isWord(part, 'from'));
            if (at > 0)
                source(segment[at], segment.slice(at + 1), 'style-from', true);
        }
    };
    const variable = (call) => {
        if (call.firstChild?.text.toLowerCase() !== 'var')
            return;
        const args = call.lastChild;
        let parts = partsOf(args);
        if (parts[0]?.type === 'argument')
            parts = partsOf(parts[0]);
        const [name, from, ...rest] = segments(parts)[0];
        if (name?.text.startsWith('--') && isWord(from, 'from') && !dropped(call))
            source(from, rest, 'style-from', false);
    };
    // A `var()` counts in the value of a declaration, not in a condition of `@supports`.
    let declared = 0;
    let next = 0;
    const icss = (before) => {
        for (; next < imports.length && imports[next].startIndex < before; next++) {
            const rule = imports[next];
            const selectors = rule.firstNamedChild;
            const selector = selectors?.namedChildCount === 1 ? selectors.firstNamedChild : undefined;
            if (selector?.type !== 'pseudo_selector' || !/^:import\(/.test(selectors.text) || dropped(rule))
                continue;
            const args = selector.namedChildren.find((child) => child.type === 'selector_arguments');
            const parts = args === undefined ? [] : partsOf(args);
            if (parts.length === 1)
                use(stringAddress(parts[0]), 'style-from');
        }
    };
    for (const node of nodes) {
        icss(node.startIndex);
        if (node.type === 'at_rule')
            atRule(node);
        else if (node.type === 'call_expression') {
            if (node.startIndex < declared)
                variable(node);
        }
        else {
            declared = Math.max(declared, node.endIndex);
            composes(node);
        }
    }
    icss(Infinity);
    return out;
}
