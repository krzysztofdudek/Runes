/**
 * The extractor of Swift: it only puts together the readers beside it. A file declares one key, `file\t<record>`, that states all it declares (swift-declares.mts, swift-facts.mts).
 */
import type { DeclaredSymbol, DependencyExtractor, ParsedFile } from './types.mjs';
import { lineReader } from './lines.mjs';
import { swiftFileFacts } from './swift-declares.mjs';
import { encodeSwiftFacts } from './swift-facts.mjs';
import { swiftUses } from './swift-uses.mjs';

function declarations(file: ParsedFile): DeclaredSymbol[] {
  return [{ symbolKey: `file\t${encodeSwiftFacts(swiftFileFacts(file.tree.rootNode, lineReader(file.content)))}`, line: 1 }];
}

export const swiftExtractor: DependencyExtractor = {
  languages: new Set(['swift']),
  rev: 1,
  declarations,
  uses: (file) => swiftUses(file.tree.rootNode, lineReader(file.content)),
};
