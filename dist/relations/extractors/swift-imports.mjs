import { swiftWritten, swiftWrittenParts } from './swift-facts.mjs';
import { swiftImport } from './swift-syntax.mjs';
export function swiftImportUse(node) {
    const read = swiftImport(node);
    const path = node.childForFieldName('path');
    if (read === undefined || path === null)
        return undefined;
    if (read.kind !== undefined)
        return { form: 'swift-declaration', written: read.path, node: path };
    return { form: 'swift-module', written: swiftWritten([swiftWrittenParts(read.path).names[0]]), node: path };
}
