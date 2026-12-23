import { swiftWritten } from './swift-facts.mjs';
import { swiftName } from './swift-syntax.mjs';
/** The text of a string literal with nothing but text in it. */
function plain(node) {
    if (node?.type !== 'string_literal')
        return undefined;
    const content = node.namedChildren.filter((child) => child !== null && child.type !== 'string_open' && child.type !== 'string_close');
    return content.length === 1 && content[0].type === 'string_content' ? content[0].text : undefined;
}
export function swiftMacroUse(node) {
    const name = node.childForFieldName('name');
    if (name === null || name.text === '')
        return undefined;
    const written = swiftName(name);
    if (written !== 'externalMacro')
        return { form: 'swift-macro', written: swiftWritten([written]), node: name };
    const list = node.namedChildren.find((child) => child?.type === 'argument_clause');
    const read = new Map();
    for (const argument of list?.namedChildren ?? []) {
        const label = argument?.childForFieldName('label');
        if (label)
            read.set(label.text, argument.childForFieldName('value'));
    }
    const module = plain(read.get('module'));
    const type = plain(read.get('type'));
    return module && type ? { form: 'swift-declaration', written: swiftWritten([module, type]), node: read.get('type') } : undefined;
}
