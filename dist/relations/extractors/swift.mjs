import { lineReader } from './lines.mjs';
import { swiftFileFacts } from './swift-declares.mjs';
import { encodeSwiftFacts } from './swift-facts.mjs';
function declarations(file) {
    return [{ symbolKey: `file\t${encodeSwiftFacts(swiftFileFacts(file.tree.rootNode, lineReader(file.content)))}`, line: 1 }];
}
export const swiftExtractor = {
    languages: new Set(['swift']),
    rev: 1,
    declarations,
    uses: () => [],
};
