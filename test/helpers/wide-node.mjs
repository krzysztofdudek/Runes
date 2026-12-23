// How the tests of wide nodes decide that a read is linear. A node with very many direct children: the flat run of ERROR nodes a malformed file parses into, one string literal of millions of escapes, a file of thousands of top-level statements. Tree-sitter keeps neither a child index nor a parent pointer, so `node.child(i)` and `node.namedChild(i)` step from the first child on every call and `node.parent` searches down from the root past the earlier children of every ancestor; an extractor that asks either for each child costs the square of the number of children. Two things hold that, neither by the clock: the steps those accessors take over the full input stay within a multiple of its length, and the processor time of the full input stays within a multiple of the time of an eighth of it, which also covers the work the extractor does beside the tree.
import assert from 'node:assert/strict';
import { withParsedFile, parsedFile } from './tree-sitter.mjs';
import { assertLinear, cpu, SMALL, withinTreeSteps } from './work.mjs';

export const SIZE = 388_000;
// Room for a hundred parent reads at the end of a file, or a few passes over every child; a quadratic read takes thousands of times the file's length.
const STEPS_PER_CHARACTER = 100;
export const repeatTo = (unit, size) => unit.repeat(Math.floor(size / unit.length));
// Unterminated strings, one per line: every grammar reads them as one long flat run of ERROR nodes.
export const malformed = (scale) => repeatTo('"a(\n', SIZE * scale);

const timed = async (extractor, filePath, language, code) => {
  let out;
  await withParsedFile(filePath, code, (tree) => {
    const file = parsedFile(filePath, code, tree, language);
    const { value, ms } = cpu(() => withinTreeSteps(tree.rootNode, STEPS_PER_CHARACTER * code.length, () => ({ uses: extractor.uses(file), declarations: extractor.declarations(file) })));
    out = { ...value.value, ms };
  });
  return out;
};

// `make(scale)` builds the input at `scale` times its full size; the result is that of the full read.
export const readsLinearly = async (extractor, filePath, language, make) => {
  const [small, full] = [make(SMALL), make(1)];
  return assertLinear(() => timed(extractor, filePath, language, small), () => timed(extractor, filePath, language, full));
};
